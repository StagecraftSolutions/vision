// Gehäuse, Blenden, Schubladen und Wannen im Rack. Den Zeichencode (public/assets/case3d.js und parts3d.js) teilen sich
// Library, Rack-Manufaktur und Vision: dort ändern, hier nur kopieren. Er stammt aus einer älteren Fassung von three.
import { Box3, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, EdgesGeometry, EquirectangularReflectionMapping, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, LineBasicMaterial, LineSegments, type Material, type Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, PlaneGeometry, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Drawer, Item, Kit, Part } from "../core/plan.ts";
import { HE, units } from "../core/rack.ts";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
declare global { interface Window { case3d?: (three: Any, body: Any, o: { he: number; rail: number | null; wheels: boolean; glass: boolean; lids: { f: boolean; r: boolean } }) => Group; Parts3D?: (three: Any, parts: Any) => Any } }

const GLASS = new MeshStandardMaterial({ color: 0x8792a6, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide });
/** three, wie der gemeinsame Zeichencode es erwartet: Farben rechnet die neue Fassung selbst um, glänzende Flächen werden matt oder rau */
class OldColor extends Color { convertSRGBToLinear() { return this; } }
class OldTexture extends CanvasTexture { constructor(c: HTMLCanvasElement) { super(c); this.colorSpace = SRGBColorSpace; } }
/** Viele gleiche Kleinteile (Bürsten): Hier genügt die Fläche, die sie zusammen füllen */
class Bristles extends Mesh { private at: Vector3[] = []; setMatrixAt(_: number, m: Matrix4) { this.at.push(new Vector3().setFromMatrixPosition(m)); }
  fill() { const a = this.at.reduce((s, x) => s.min(x), this.at[0].clone()), b = this.at.reduce((s, x) => s.max(x), this.at[0].clone()), h = new Vector3(); this.geometry.computeBoundingBox(); this.geometry.boundingBox!.getSize(h); b.add(h); a.sub(h).add(b).multiplyScalar(0.5); const s = b.clone().sub(a).multiplyScalar(2); return new BoxGeometry(s.x, s.y, 1).translate(a.x, a.y, a.z); } }
export const OLD = {
  Box3, BoxGeometry, CylinderGeometry, DoubleSide, EdgesGeometry, ExtrudeGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Object3D, Path, PlaneGeometry, Shape, SphereGeometry, Vector3,
  BufferGeometry, CatmullRomCurve3, EquirectangularReflectionMapping, Float32BufferAttribute, LatheGeometry, MeshStandardMaterial, RepeatWrapping, TorusGeometry, TubeGeometry, Vector2,
  MeshLambertMaterial: class { constructor(o: Any) { return new MeshStandardMaterial({ ...o, metalness: 0, roughness: 0.95 }); } },
  Color: OldColor, CanvasTexture: OldTexture, InstancedMesh: Bristles, sRGBEncoding: "",
  MeshPhongMaterial: class { constructor(o: Any) { const { shininess = 18, specular: _, ...rest } = o; if (rest.transparent) return GLASS; return new MeshStandardMaterial({ ...rest, metalness: shininess > 40 ? 0.3 : 0.05, roughness: Math.max(0.35, 0.85 - shininess / 120) }); } },
};
/** Ein Netz je Material statt hunderter Einzelteile */
export function flat(from: Object3D): Group {
  const out = new Group(), sets = new Map<Material, BufferGeometry[]>(), edges: BufferGeometry[] = []; let ink: Material | null = null;
  from.updateMatrixWorld(true); const back = from.matrixWorld.clone().invert();
  const far = Math.max(0, ...from.children.map((o) => o.userData.travel ?? 0));
  const walk = (o: Object3D) => {
    if (o !== from && o.userData.travel) { const g = flat(o), share = o.userData.travel / far; if (share < 1) { g.name = "schiene"; g.userData = { mm: true, share }; } else { g.name = "kasten"; g.userData.mm = true; } out.add(g); return; }   // fährt für sich aus
    const m = o as Mesh, at = back.clone().multiply(o.matrixWorld);
    if ((o as Any).isLineSegments) { edges.push(m.geometry.clone().applyMatrix4(at)); ink = m.material as Material; }
    else if (m.isMesh) {
      let g = (m instanceof Bristles ? m.fill() : m.geometry.clone()).applyMatrix4(at); if (g.index) g = g.toNonIndexed(); g.clearGroups();
      const mat = m.material as Material; (sets.get(mat) ?? sets.set(mat, []).get(mat)!).push(g);
    }
    for (const c of o.children) walk(c);
  };
  walk(from);
  // Zusammen geht nur, was dieselben Angaben je Punkt hat
  for (const [mat, list] of sets) { const kinds = new Map<string, BufferGeometry[]>(); for (const g of list) { const k = Object.keys(g.attributes).sort().join(); (kinds.get(k) ?? kinds.set(k, []).get(k)!).push(g); } for (const l of kinds.values()) out.add(new Mesh(mergeGeometries(l), mat)); }
  if (edges.length) { const l = new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(edges.flatMap((e) => [...e.getAttribute("position").array]), 3)), ink!); l.raycast = () => {}; out.add(l); }
  return out;
}

const scripts = new Map<string, Promise<void>>();
export function script(name: string) {
  let p = scripts.get(name);
  if (!p) { p = new Promise<void>((ok, no) => { const s = document.createElement("script"); s.src = `/assets/${name}`; s.onload = () => ok(); s.onerror = () => { scripts.delete(name); no(new Error(name)); }; document.head.append(s); }); scripts.set(name, p); }
  return p;
}
const done = new Map<string, Promise<Group | null>>();
export const once = (key: string, make: () => Promise<Group>) => { let p = done.get(key); if (!p) { p = make().catch(() => { done.delete(key); return null; }); done.set(key, p); } return p.then((g) => g?.clone() ?? null); };

/** ProCase-Gehäuse nach den Maßen der Library. `glass`: durchsichtige Wände zum Einbauen */
export function drawnCase(p: Part, rail: number | null, glass: boolean, lids: Item["lids"] = {}): Promise<Group | null> {
  const b = p.bay!, body = b.body!, on = { f: !glass && !!lids.vorn, r: !glass && !!lids.hinten };
  return once(JSON.stringify([body, b.he, rail, glass, on, b.dolly]), async () => { await script("case3d.js"); return flat(window.case3d!(OLD, body, { he: b.he, rail, wheels: !!body.castor || !!b.dolly, glass, lids: on })); });
}
const WALL = new MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.8, side: DoubleSide }), RAIL = new MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.3, roughness: 0.45 }); RAIL.name = "alu";
/** Einfaches Gehäuse nach Maß: Wände, Boden, Deckel und Schienen */
export function plainCase(p: Part, rail: number | null, glass: boolean): Group {
  const g = new Group(), b = p.bay!, { min, max } = p.box!, H = b.he * HE, t = Math.max(6, Math.min(12, (max[0] - min[0] - 484) / 2)), box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const low = Math.max(-0.5, min[1] + 9), high = Math.min(H + 0.5, max[1] - 9), shell = [box(min[0], min[0] + t, min[1], max[1], min[2], max[2]), box(max[0] - t, max[0], min[1], max[1], min[2], max[2]), box(min[0] + t, max[0] - t, min[1], low, min[2], max[2]), box(min[0] + t, max[0] - t, high, max[1], min[2], max[2])];
  if (b.rear === "keine") shell.push(box(min[0] + t, max[0] - t, low, high, min[2], min[2] + 6));   // ohne hintere Schiene ist die Rückwand meist fest
  const side = max[0] - t;
  g.add(new Mesh(mergeGeometries(shell), glass ? GLASS : WALL), new Mesh(mergeGeometries([0, ...(rail === null ? [] : [-rail])].flatMap((z, k) => [-1, 1].map((s) => box(Math.min(s * 225, s * side), Math.max(s * 225, s * side), 0, H, z + (k ? 0 : -2), z + (k ? 2 : 0))))), RAIL));
  return g;
}

/** Inlay mit Mikrofonen in den ausfahrbaren Kasten legen. Der Zeichencode der Library kennt es nur als eigenes Teil */
function inlay(P: Any, K: Any, g: Group, it: Any, d: Drawer) {
  const I = P.INLAYS[d.inlay!]?.inlay, box = g.children.find((c) => c.userData.travel); if (!I || !box) return;
  const end = Math.min(box.userData.travel + 10, P.drawerDepth(it) - 3), n = box.children.length; P.inlay(OLD, K, box, { ...it, mics: d.mics, packs: d.packs, caps: d.caps, gearOff: d.off }, I, 3, Math.max(2, (end - I.d) / 2));
  box.children[n]?.scale.setX(399 / Math.max(399, I.w));   // der Schaum ist etwas breiter als der Kasten und wird eingedrückt
}
let sizes: Promise<unknown> | null = null;
/** Blende, Schublade oder Wanne aus den Zeichenangaben der Library. `url` nennt die Maße dazu */
export function drawnKit(p: Part, kit: Kit, url: string, inside?: Drawer): Promise<Group | null> {
  return once(JSON.stringify([kit, inside]), async () => {
    sizes ??= fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { sizes = null; throw e; });
    const [parts] = await Promise.all([sizes, script("parts3d.js")]), P = window.Parts3D!(OLD, parts), K = P.kit(), g = new Group(), h = units(p)! * HE - 0.8, it = { ...kit, ...(kit.cutLen ? { cut: true } : {}), ...(inside?.foam ? { foam: true } : {}), devs: [] };
    if (kit.kind === "drawer") { P.drawer(OLD, K, g, it, h); if (inside?.inlay) inlay(P, K, g, it, inside); }
    else if (kit.kind === "shelf") { P.shelf(OLD, K, g, it, h); for (const s of [-1, 1]) K.plate(g, s < 0 ? -P.W19 / 2 : P.W19 / 2 - 17, s < 0 ? 17 - P.W19 / 2 : P.W19 / 2, 0, h, -3, 0, K.mat(0x202226, 22, 0x34383e), P.earHoles(h, s)); }
    else P.cover(OLD, K, g, kit.kind === "label" ? { ...it, kind: "blank" } : it, h);
    const out = flat(g), z = p.size[2] / 2 - 3; for (const c of out.children) if (c.userData.mm) c.children.forEach((x) => { x.position.z += z; }); else c.position.z += z;   // Schienenebene liegt 3 mm hinter der Vorderkante
    return out;
  });
}

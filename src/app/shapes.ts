// Formen für Teile ohne Modelldatei: Kasten nach Maß und die Beispielteile.
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Part, Vec3 } from "../core/plan.ts";
import { TRUSS } from "../core/parts.ts";

const mat = (color: number, metalness = 0, roughness = 0.7) => new MeshStandardMaterial({ color, metalness, roughness });
const ALU = mat(0xb9bec6, 0.35, 0.45), BOX = mat(0x5b6474), BLACK = mat(0x20242b), DECK = mat(0x4a3526), LENS = new MeshBasicMaterial({ color: 0xfff1cf });
const BEAM = new MeshBasicMaterial({ color: 0xffe2a6, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide });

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

/** Baut die Form eines Teils um seinen Ursprung, Maße in mm */
export function shape(p: Part): Group {
  const g = new Group(), [w, h, d] = p.size, m = p.model && "shape" in p.model ? p.model : null;
  if (m?.shape === "truss") g.add(new Mesh(mergeGeometries(trussRun(-w / 2, w / 2)), ALU));
  else if (m?.shape === "corner") {
    const x = new Vector3(1, 0, 0), geo = (m.arms ?? []).flatMap((a) => trussRun(-TRUSS.chord, p.docks[0].origin.reduce((s, v) => Math.max(s, Math.abs(v)), 0)).map((t) => t.applyQuaternion(new Quaternion().setFromUnitVectors(x, new Vector3(...a)))));
    g.add(new Mesh(mergeGeometries(geo), ALU));
  } else if (m?.shape === "lamp") {
    const body = new Mesh(new CylinderGeometry(95, 120, 260, 24).translate(0, -265, 0), BLACK), yoke = new Mesh(mergeGeometries([new BoxGeometry(60, 70, 60), new BoxGeometry(290, 16, 40).translate(0, -60, 0), new BoxGeometry(12, 210, 40).translate(-140, -160, 0), new BoxGeometry(12, 210, 40).translate(140, -160, 0)]), BLACK);
    const lens = new Mesh(new CylinderGeometry(105, 105, 6, 24).translate(0, -397, 0), LENS);
    const beam = new Mesh(new ConeGeometry(1, 1, 32, 1, true).translate(0, -0.5, 0), BEAM);   // Höhe setzt der Viewer: bis zum Boden
    beam.name = "beam"; beam.position.y = -400; beam.raycast = () => {};
    g.add(body, yoke, lens, beam);
  } else {
    const y = p.origin === "top" ? -h / 2 : p.origin === "bottom" ? h / 2 : 0;
    g.add(new Mesh(new BoxGeometry(w, h, d).translate(0, y, 0), m?.shape === "base" ? ALU : p.origin === "top" ? DECK : BOX));
  }
  return g;
}
/** Vier Füße eines Podests bis zum Boden. Nur Darstellung: Anzahl und Artikel rechnet Vision später aus. */
export function legs(p: Part, height: number): Mesh | null {
  const len = height - p.size[1];
  if (len < 20) return null;
  const x = p.size[0] / 2 - (p.legInset ?? 60), z = p.size[2] / 2 - Math.min(p.legInset ?? 60, p.size[2] / 2 - 45);
  return new Mesh(mergeGeometries([-x, x].flatMap((a) => [-z, z].map((b) => new CylinderGeometry(24, 24, len, 12).translate(a, -p.size[1] - len / 2, b)))), ALU);
}

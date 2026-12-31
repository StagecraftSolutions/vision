// Öffnungswinkel der Lautsprecher in der 3D-Ansicht. Ein Line-Array zeigt einen gemeinsamen Kegel vom obersten bis zum untersten Element.
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { arrayOf } from "../core/array.ts";
import { extent, type Item, type Part } from "../core/plan.ts";
import { mates } from "../core/snap.ts";

const FACE = new MeshBasicMaterial({ color: 0x4b94f0, transparent: true, opacity: 0.08, side: DoubleSide, depthWrite: false }), EDGE = new LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.8 });
/** Gezeichnete Länge in mm, am Boden ist Schluss */
const LONG = 20000, FAN = 14, RAD = Math.PI / 180;

/** `sel`: Sind Lautsprecher ausgewählt, erscheinen nur ihre Kegel */
export function soundCones(items: Item[], parts: Record<string, Part>, sel: Set<string>): Group {
  const g = new Group(), list = items.filter((i) => parts[i.part].sound), all = list.length ? mates(items, parts) : [], seen = new Set<string>(), some = list.some((i) => sel.has(i.id));
  for (const i of list) {
    if (seen.has(i.id)) continue; const a = arrayOf(i.id, items, parts, all), row = a?.modules ?? [i]; for (const m of row) seen.add(m.id); if (some && !row.some((m) => sel.has(m.id))) continue;
    const [wide, high] = parts[i.part].sound!.coverage, ends = [row[0], row.at(-1)!].map((m, k) => {
      const q = new Quaternion(...m.rot), { min, max } = extent(parts[m.part]), from = new Vector3(0, (min[1] + max[1]) / 2, max[2]).applyQuaternion(q).add(new Vector3(...m.pos));
      return Array.from({ length: FAN + 1 }, (_, j) => { const w = (j / FAN - 0.5) * wide * RAD, e = (k ? -1 : 1) * high / 2 * RAD, dir = new Vector3(Math.sin(w) * Math.cos(e), Math.sin(e), Math.cos(w) * Math.cos(e)).applyQuaternion(q), len = dir.y < 0 ? Math.min(LONG, from.y / -dir.y) : LONG; return [from, from.clone().addScaledVector(dir, Math.max(0, len))] as const; });
    });
    const tri: number[] = [], line: number[] = [], put = (to: number[], ...p: Vector3[]) => { for (const x of p) to.push(x.x, x.y, x.z); };
    for (const fan of ends) for (let j = 0; j < FAN; j++) { put(tri, fan[j][0], fan[j][1], fan[j + 1][1]); put(line, fan[j][1], fan[j + 1][1]); }
    for (const j of [0, FAN]) { put(tri, ends[0][j][0], ends[0][j][1], ends[1][j][1], ends[0][j][0], ends[1][j][1], ends[1][j][0]); put(line, ends[0][j][1], ends[1][j][1]); for (const fan of ends) put(line, fan[j][0], fan[j][1]); }
    const mesh = new Mesh(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(tri, 3)), FACE), edge = new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(line, 3)), EDGE);
    for (const o of [mesh, edge]) { o.raycast = () => {}; o.renderOrder = 2; g.add(o); }
  }
  return g;
}

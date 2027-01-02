// Anstoßen im Raum: findet schnell die Dreiecke nahe einer Kugel und schiebt sie heraus. Je Netz ein Baum aus Hüllquadern, einmal gebaut.
import { Box3, type Matrix4, Triangle, Vector3 } from "three";

/** Ecken als x, y, z hintereinander, `index` je drei Ecken ein Dreieck */
export interface Net { at: ArrayLike<number>; index: ArrayLike<number> | null }
const LEAF = 8;
export class Hull {
  private order: Uint32Array; private nodes: number[] = []; private net: Net; readonly count: number;
  constructor(net: Net) {
    this.net = net; const n = (this.count = Math.floor((net.index ? net.index.length : net.at.length / 3) / 3)), low = new Float32Array(n * 3), high = new Float32Array(n * 3), { at } = net; this.order = Uint32Array.from({ length: n }, (_, k) => k);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const a = at[this.corner(t, 0) * 3 + k], b = at[this.corner(t, 1) * 3 + k], c = at[this.corner(t, 2) * 3 + k]; low[t * 3 + k] = Math.min(a, b, c); high[t * 3 + k] = Math.max(a, b, c); }
    if (n) this.split(0, n, low, high);
  }
  private corner(t: number, k: number) { return this.net.index ? this.net.index[t * 3 + k] : t * 3 + k; }
  /** Knoten: Hüllquader (6), dann erstes Dreieck und Anzahl, oder −1 und der zweite Ast. Der erste folgt direkt */
  private split(from: number, to: number, low: Float32Array, high: Float32Array): number {
    const at = this.nodes.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], { order } = this;
    for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], low[order[i] * 3 + k]); hi[k] = Math.max(hi[k], high[order[i] * 3 + k]); }
    this.nodes.push(...lo, ...hi, from, to - from); if (to - from <= LEAF) return at;
    const size = hi.map((x, k) => x - lo[k]), k = size.indexOf(Math.max(...size)), mid = (from + to) >> 1, part = order.subarray(from, to); part.sort((a, b) => low[a * 3 + k] + high[a * 3 + k] - low[b * 3 + k] - high[b * 3 + k]);
    this.nodes[at + 6] = -1; this.split(from, mid, low, high); this.nodes[at + 7] = this.split(mid, to, low, high); return at;
  }
  /** Alle Dreiecke, deren Hüllquader `b` berührt */
  near(b: Box3, each: (a: Vector3, b: Vector3, c: Vector3) => void) {
    if (!this.count) return; const { nodes: n, order } = this, todo = [0], { min, max } = b, v = (t: number, k: number, to: Vector3) => to.fromArray(this.net.at as number[], this.corner(t, k) * 3);
    while (todo.length) { const i = todo.pop()!; if (n[i] > max.x || n[i + 1] > max.y || n[i + 2] > max.z || n[i + 3] < min.x || n[i + 4] < min.y || n[i + 5] < min.z) continue;
      if (n[i + 6] < 0) todo.push(i + 8, n[i + 7]); else for (let k = 0; k < n[i + 7]; k++) { const t = order[n[i + 6] + k]; each(v(t, 0, A), v(t, 1, B), v(t, 2, C)); } }
  }
}
const A = new Vector3(), B = new Vector3(), C = new Vector3();

/** Ein Netz an seinem Platz im Raum */
export interface Body { hull: () => Hull; matrix: Matrix4; inverse: Matrix4; box: Box3 }
/** Schiebt die Kugel aus allen Netzen und gibt die mittlere Richtung zurück, null ohne Berührung. Alles in der Einheit des Raums */
export function pushOut(bodies: Body[], p: Vector3, r: number): Vector3 | null {
  const sum = new Vector3(), tri = new Triangle(), q = new Vector3(), box = new Box3(), local = new Box3(); let hit = false;
  for (let round = 0; round < 3; round++) {
    let deep = 0; const out = new Vector3(); box.setFromCenterAndSize(p, q.setScalar(2 * r).clone());
    for (const b of bodies) if (b.box.intersectsBox(box)) b.hull().near(local.copy(box).applyMatrix4(b.inverse), (x, y, z) => {
      tri.a.copy(x).applyMatrix4(b.matrix); tri.b.copy(y).applyMatrix4(b.matrix); tri.c.copy(z).applyMatrix4(b.matrix); tri.closestPointToPoint(p, q); const d = q.distanceTo(p); if (r - d <= deep) return;
      if (d > 1e-6) out.copy(p).sub(q).divideScalar(d); else tri.getNormal(out); deep = r - d; });
    if (deep < r * 1e-3) break; hit = true; p.addScaledVector(out, deep); sum.addScaledVector(out, deep);
  }
  return hit && sum.lengthSq() > 0 ? sum.normalize() : null;
}

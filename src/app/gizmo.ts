// Griffe an der Auswahl: Pfeile verschieben entlang einer Achse, Flächen in einer Ebene, Bögen drehen.
import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, type Raycaster, TorusGeometry, Vector3 } from "three";

export type Axis = 0 | 1 | 2;
export interface Handle { kind: "move" | "plane" | "turn"; axis: Axis }
/** Farben der Achsen wie in den meisten CAD-Programmen: links/rechts rot, Höhe grün, vorn/hinten blau */
export const AXES = [0xff5a5f, 0x4fcf83, 0x4b94f0] as const;
const HOT = 0xffd34d, UNIT = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
/** dreht +y auf die Achse, für Bögen und Flächen +z */
const FROM_Y = UNIT.map((a) => new Quaternion().setFromUnitVectors(UNIT[1], a)), FROM_Z = [new Quaternion().setFromAxisAngle(UNIT[1], -Math.PI / 2), new Quaternion().setFromAxisAngle(UNIT[0], Math.PI / 2), new Quaternion()];

export class Gizmo extends Group {
  private grips: { h: Handle; show: Mesh[]; hit: Mesh; mat: MeshBasicMaterial }[] = [];
  private hot: Handle | null = null;
  constructor() {
    super(); this.visible = false;
    const shaft = new CylinderGeometry(0.014, 0.014, 0.75, 8).translate(0, 0.55, 0), tip = new ConeGeometry(0.055, 0.2, 14).translate(0, 1, 0), grab = new BoxGeometry(0.16, 0.85, 0.16).translate(0, 0.68, 0);
    const sheet = new PlaneGeometry(0.2, 0.2).translate(0.33, 0.33, 0), sheetHit = new PlaneGeometry(0.24, 0.24).translate(0.33, 0.33, 0), arc = new TorusGeometry(0.72, 0.014, 6, 24, Math.PI / 2), arcHit = new TorusGeometry(0.72, 0.07, 5, 16, Math.PI / 2);
    for (const axis of [0, 1, 2] as const) {
      const add = (kind: Handle["kind"], q: Quaternion, hit: Mesh["geometry"], ...show: Mesh["geometry"][]) => {
        const mat = new MeshBasicMaterial({ color: AXES[axis], depthTest: false, transparent: true, opacity: kind === "plane" ? 0.5 : 0.95, side: DoubleSide });
        const all = show.map((g) => { const m = new Mesh(g, mat); m.quaternion.copy(q); m.renderOrder = 6; this.add(m); return m; }), h = new Mesh(hit); h.quaternion.copy(q); h.visible = false; this.add(h);   // unsichtbar, aber greifbar: der Strahl prüft nur die Form
        this.grips.push({ h: { kind, axis }, show: all, hit: h, mat });
      };
      add("move", FROM_Y[axis], grab, shaft, tip); add("plane", FROM_Z[axis], sheetHit, sheet); add("turn", FROM_Z[axis], arcHit, arc);
    }
  }
  /** Richtung einer Achse im Raum */
  dir(axis: Axis): Vector3 { return UNIT[axis].clone().applyQuaternion(this.quaternion); }
  /** Blendet aus, was in dieser Blickrichtung nicht zu greifen ist. `turnOnly`: nur um diese Achse drehen */
  face(look: Vector3, turnOnly?: Axis) {
    for (const g of this.grips) {
      const k = Math.abs(this.dir(g.h.axis).dot(look)), on = g.h.kind === "move" ? k < 0.97 : k > 0.2 && !(g.h.kind === "turn" && turnOnly !== undefined && g.h.axis !== turnOnly);
      g.hit.userData.on = on; for (const m of g.show) m.visible = on;
    }
  }
  pick(ray: Raycaster): Handle | null {
    if (!this.visible) return null; this.updateMatrixWorld(true);
    const hit = ray.intersectObjects(this.grips.filter((g) => g.hit.userData.on).map((g) => g.hit), false)[0];
    return hit ? this.grips.find((g) => g.hit === hit.object)!.h : null;
  }
  /** Hebt einen Griff hervor. Ergebnis: ob sich etwas geändert hat */
  light(h: Handle | null): boolean {
    if (h === this.hot) return false; this.hot = h;
    for (const g of this.grips) g.mat.color.set(g.h === h ? HOT : AXES[g.h.axis]);
    return true;
  }
}

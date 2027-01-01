// Griffe an der Auswahl: Pfeile verschieben entlang einer Achse, Flächen in einer Ebene, Bögen drehen.
import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, type Raycaster, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { Axis as Motion } from "../core/axes.ts";

export type Axis = 0 | 1 | 2;
export interface Handle { kind: "move" | "plane" | "turn"; axis: Axis }
/** Farben der Achsen wie in den meisten CAD-Programmen: links/rechts rot, Höhe grün, vorn/hinten blau */
export const AXES = [0xff5a5f, 0x4fcf83, 0x4b94f0] as const;
const HOT = 0xffd34d, UNIT = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const BALL = new SphereGeometry(1, 18, 12), HIT = new SphereGeometry(1, 8, 6), CONE = new ConeGeometry(0.8, 1.5, 16), ROD = new CylinderGeometry(0.28, 0.28, 2.6, 10);
/** dreht +y auf die Achse, für Bögen und Flächen +z */
const FROM_Y = UNIT.map((a) => new Quaternion().setFromUnitVectors(UNIT[1], a)), FROM_Z = [new Quaternion().setFromAxisAngle(UNIT[1], -Math.PI / 2), new Quaternion().setFromAxisAngle(UNIT[0], Math.PI / 2), new Quaternion()];

export class Gizmo extends Group {
  private grips: { h: Handle; show: Mesh[]; hit: Mesh; mat: MeshBasicMaterial }[] = [];
  private hot: Handle | null = null;
  /** Nur diese Griffe zeigen */
  only: ((h: Handle) => boolean) | null = null;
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
      const k = Math.abs(this.dir(g.h.axis).dot(look)), on = (g.h.kind === "move" ? k < 0.97 : k > 0.2) && !(g.h.kind === "turn" && turnOnly !== undefined && g.h.axis !== turnOnly) && (!this.only || this.only(g.h));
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

/** Farbe aller eingebauten Bewegungsachsen, damit man sie nicht mit den Griffen fürs Verschieben verwechselt */
export const MOTION = 0xd6a4ff;
const CASE = new LineMaterial({ color: 0x140a22, linewidth: 5.5, transparent: true, opacity: 0.7, depthTest: false }), RAIL = new LineMaterial({ color: MOTION, linewidth: 2.4, transparent: true, opacity: 0.95, depthTest: false }), TICK = new LineMaterial({ color: MOTION, linewidth: 1.4, transparent: true, opacity: 0.6, depthTest: false });
const strokes = (at: Vector3[]) => new LineSegmentsGeometry().setPositions(at.flatMap((p) => p.toArray()));
const solid = (color: number, opacity = 1) => new MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity });
/**
 * Bewegungsachsen: um eine Drehachse ein Kreis mit Anfasspunkt an der heutigen Stellung, an einem Auszug ein Doppelpfeil.
 * Der Kreis ist so weit gezogen, wie die Achse reicht, Striche stehen alle 15°.
 */
export class Rings extends Group {
  private list: { axis: Motion; body: Group; knob: Group; hit: Mesh; mat: MeshBasicMaterial; reach: number; radius: number }[] = [];
  private hot: Motion | null = null;
  /** Farbe der Anfasser, bei Überlast rot */
  tone = MOTION;
  /** `reach`: Abstand der bewegten Teile von der Achse in mm */
  set(axes: { axis: Motion; reach: number }[]) {
    for (const l of this.list) l.body.traverse((n) => { const m = n as Mesh; if (m.userData.own) m.geometry.dispose(); }); this.clear(); this.list = []; this.hot = null;
    for (const { axis, reach } of axes) {
      const body = new Group(), knob = new Group(), mat = solid(this.tone), hit = new Mesh(HIT); hit.visible = false; body.position.copy(axis.at);
      if (axis.kind === "slide") {
        for (const s of [1, -1]) { const c = new Mesh(CONE, mat); c.position.y = s * 1.9; if (s < 0) c.rotation.x = Math.PI; c.renderOrder = 8; knob.add(c); }
        const r = new Mesh(ROD, mat); r.renderOrder = 8; knob.add(r); hit.scale.set(1.6, 3.2, 1.6); knob.quaternion.setFromUnitVectors(UNIT[1], axis.dir);
      } else {
        const w = axis.dir.clone().cross(axis.zeroDir), at = (deg: number, r: number) => axis.zeroDir.clone().multiplyScalar(Math.cos((deg * Math.PI) / 180) * r).addScaledVector(w, Math.sin((deg * Math.PI) / 180) * r);
        const [from, to] = axis.endless ? [-180, 180] : [axis.min, axis.max], n = Math.max(4, Math.round((to - from) / 4)), arc: Vector3[] = [], ticks: Vector3[] = [];
        for (let k = 0; k < n; k++) for (const j of [k, k + 1]) arc.push(at(from + ((to - from) * j) / n, 1));
        for (let d = Math.ceil(from / 15) * 15; d <= to; d += 15) ticks.push(at(d, 1), at(d, d % 90 ? 0.94 : 0.88));
        // Begrenzte Achse: Der ganze Kreis läuft dünn mit, Striche zu den Endlagen zeigen den Bereich
        const ring: Vector3[] = [], hub = new Vector3(), spokes = [hub, at(axis.value, 1), ...(axis.endless ? [] : [hub, at(from, 1.06), hub, at(to, 1.06)])];
        if (!axis.endless) for (let k = 0; k < 90; k++) ring.push(at(k * 4, 1), at(k * 4 + 4, 1));
        for (const [g, m, o] of [...(ring.length ? [[strokes(ring), TICK, 7]] : []), [strokes(spokes), TICK, 8], [strokes(arc), CASE, 7], [strokes(arc), RAIL, 8], ...(ticks.length ? [[strokes(ticks), TICK, 8]] : [])] as [LineSegmentsGeometry, LineMaterial, number][]) { const l = new LineSegments2(g, m); l.userData.own = true; l.renderOrder = o; body.add(l); }
        const halo = new Mesh(BALL, solid(0x140a22, 0.75)), dot = new Mesh(BALL, mat); halo.scale.setScalar(1.35); halo.renderOrder = 9; dot.renderOrder = 10; knob.add(halo, dot); knob.position.copy(at(axis.value, 1)); hit.scale.setScalar(2);
      }
      knob.add(hit); body.add(knob); this.add(body); this.list.push({ axis, body, knob, hit, mat, reach, radius: 1 });
    }
  }
  /** Hält Kreis und Anfasspunkt in Bildschirmgröße. `px`: mm je Bildpunkt an der Achse */
  fit(px: (at: Vector3) => number) {
    this.list.forEach((l, k) => { const p = px(l.axis.at); l.radius = l.axis.kind === "slide" ? 1 : Math.max(l.reach + p * 14, p * (112 + k * 10)); l.body.scale.setScalar(l.radius); l.knob.scale.setScalar((p * (l.axis.kind === "slide" ? 11 : 8)) / l.radius); });
  }
  pick(ray: Raycaster): { axis: Motion; radius: number } | null {
    if (!this.visible) return null; this.updateMatrixWorld(true);
    const h = ray.intersectObjects(this.list.map((l) => l.hit), false)[0], l = h && this.list.find((x) => x.hit === h.object); return l ? { axis: l.axis, radius: l.radius } : null;
  }
  light(axis: Motion | null): boolean { if (axis === this.hot) return false; this.hot = axis; for (const l of this.list) l.mat.color.set(l.axis === axis && this.tone === MOTION ? HOT : this.tone); return true; }
}

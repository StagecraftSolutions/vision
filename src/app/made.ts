// Zeichnet selbst angelegte Komponenten aus ihren Angaben.
import { CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FRONT, HE, holesOf, type Make } from "../core/make.ts";
import { gridOf } from "../core/panel.ts";

const PANEL = new MeshStandardMaterial({ color: 0x737c89, metalness: 0.15, roughness: 0.55 }), SCREW = new MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.4, roughness: 0.4 });

const circle = (x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
/** Steckerfeld der Library: D-Löcher in gleichmäßigen Reihen */
export const holes = (grid: [number, number]) => made({ kind: "blende", he: grid[1], thick: 2, cutouts: gridOf(grid).map((at, k) => ({ id: String(k), type: "d" as const, ...at, w: 24, h: 24, label: "" })) });
/** Rackblende mit echten Durchbrüchen, Vorderseite nach vorn. Ursprung: Mitte der Unterkante */
export function made(m: Extract<Make, { kind: "blende" }>): Group {
  const g = new Group(), H = m.he * HE, out = new Shape();
  out.moveTo(-FRONT / 2, 0); out.lineTo(FRONT / 2, 0); out.lineTo(FRONT / 2, H); out.lineTo(-FRONT / 2, H); out.closePath();
  for (const c of m.cutouts) for (const q of holesOf(c)) {
    const x = c.x + (q.x ?? 0) - FRONT / 2, y = H - c.y - (q.y ?? 0);
    if (q.t !== "r") out.holes.push(circle(x, y, q.d! / 2));
    else { const p = new Path(), a = q.w! / 2, b = q.h! / 2; p.moveTo(x - a, y - b); p.lineTo(x - a, y + b); p.lineTo(x + a, y + b); p.lineTo(x + a, y - b); p.closePath(); out.holes.push(p); }
  }
  g.add(new Mesh(new ExtrudeGeometry(out, { depth: m.thick, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -m.thick / 2), PANEL));
  // Rackschrauben im Lochraster einer Höheneinheit: 6,35 mm ab Rand
  const at = H < 30 ? [H / 2] : [6.35, H - 6.35];
  g.add(new Mesh(mergeGeometries([-1, 1].flatMap((s) => at.map((y) => new CylinderGeometry(4.5, 4.5, 2.4, 16).rotateX(Math.PI / 2).translate(s * 232.55, y, m.thick / 2 + 1.2)))), SCREW));
  return g;
}

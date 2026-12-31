// Zeichnet selbst angelegte Komponenten aus ihren Angaben.
import { CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { D, FRONT, HE, type Make } from "../core/make.ts";

const PANEL = new MeshStandardMaterial({ color: 0x737c89, metalness: 0.15, roughness: 0.55 }), SCREW = new MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.4, roughness: 0.4 });

const circle = (x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
/** Steckerfeld der Library: D-Löcher in gleichmäßigen Reihen */
export const holes = ([cols, rows]: [number, number]) => made({ kind: "blende", he: rows, thick: 2, cutouts: Array.from({ length: cols * rows }, (_, k) => ({ id: String(k), type: "d" as const, x: FRONT / 2 + ((k % cols) - (cols - 1) / 2) * Math.min(35, 440 / cols), y: (Math.floor(k / cols) + 0.5) * HE, w: 24, h: 24, label: "" })) });
/** Rackblende mit echten Durchbrüchen, Vorderseite nach vorn. Ursprung: Mitte der Unterkante */
export function made(m: Extract<Make, { kind: "blende" }>): Group {
  const g = new Group(), H = m.he * HE, out = new Shape();
  out.moveTo(-FRONT / 2, 0); out.lineTo(FRONT / 2, 0); out.lineTo(FRONT / 2, H); out.lineTo(-FRONT / 2, H); out.closePath();
  for (const c of m.cutouts) {
    const x = c.x - FRONT / 2, y = H - c.y;
    if (c.type === "d") out.holes.push(circle(x, y, D.hole / 2), circle(x - D.dx, y + D.dy, D.screw / 2), circle(x + D.dx, y - D.dy, D.screw / 2));
    else if (c.type === "rund") out.holes.push(circle(x, y, c.w / 2));
    else { const p = new Path(), a = c.w / 2, b = c.h / 2; p.moveTo(x - a, y - b); p.lineTo(x - a, y + b); p.lineTo(x + a, y + b); p.lineTo(x + a, y - b); p.closePath(); out.holes.push(p); }
  }
  g.add(new Mesh(new ExtrudeGeometry(out, { depth: m.thick, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -m.thick / 2), PANEL));
  // Rackschrauben im Lochraster einer Höheneinheit: 6,35 mm ab Rand
  const at = H < 30 ? [H / 2] : [6.35, H - 6.35];
  g.add(new Mesh(mergeGeometries([-1, 1].flatMap((s) => at.map((y) => new CylinderGeometry(4.5, 4.5, 2.4, 16).rotateX(Math.PI / 2).translate(s * 232.55, y, m.thick / 2 + 1.2)))), SCREW));
  return g;
}

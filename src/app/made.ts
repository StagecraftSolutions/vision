// Zeichnet selbst angelegte Komponenten aus ihren Angaben.
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FRONT, HE, holesOf, type Cutout, type Make } from "../core/make.ts";
import { gridOf, type Face } from "../core/panel.ts";
import type { Part } from "../core/plan.ts";
import { frontOf, SIDE } from "../core/sysboxx.ts";

const PANEL = new MeshStandardMaterial({ color: 0x737c89, metalness: 0.15, roughness: 0.55 }), SCREW = new MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.4, roughness: 0.4 });

const circle = (x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
/** Steckerfeld der Library: D-Löcher in gleichmäßigen Reihen */
export const holes = (grid: [number, number]) => made({ kind: "blende", he: grid[1], thick: 2, cutouts: gridOf(grid).map((at, k) => ({ id: String(k), type: "d" as const, ...at, w: 24, h: 24, label: "" })) });
const DARK = new MeshStandardMaterial({ color: 0x1d2023, metalness: 0.2, roughness: 0.6 }), ZINC = new MeshStandardMaterial({ color: 0x8f959b, metalness: 0.4, roughness: 0.5 }), HULL = new MeshStandardMaterial({ color: 0x2c2f33, metalness: 0.2, roughness: 0.6 });
/** Lochkontur eines Ausschnitts. `H`: Höhe der Front, y zählt darin nach oben */
function cutInto(out: Shape, c: Cutout, H: number) {
  for (const q of holesOf(c)) {
    const x = c.x + (q.x ?? 0) - FRONT / 2, y = H - c.y - (q.y ?? 0);
    if (q.t !== "r") out.holes.push(circle(x, y, q.d! / 2));
    else { const p = new Path(), a = q.w! / 2, b = q.h! / 2; p.moveTo(x - a, y - b); p.lineTo(x - a, y + b); p.lineTo(x + a, y + b); p.lineTo(x + a, y - b); p.closePath(); out.holes.push(p); }
  }
}
/** SYSBOXX: Seitenteile mit Rackohr, Gehäuse nach hinten offen, vorn die Bleche mit ihren Löchern. Leerbleche für freie Plätze sind heller */
export function sysboxx(p: Part, face?: Face): Group {
  const g = new Group(), [, H, d] = p.size, f = frontOf(p, face), z = d / 2, inner = FRONT - 2 * SIDE, sheets = { dark: [] as ExtrudeGeometry[], zinc: [] as ExtrudeGeometry[] }, all = [...f.m.cutouts, ...f.fixed];
  for (const q of f.plates) {
    const s = new Shape(), x0 = q.x - FRONT / 2 + 0.3, x1 = x0 + q.w - 0.6, y1 = H - q.y - 1, y0 = Math.max(1, H - q.y - q.h + 1); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
    if (q.b) for (const c of all) if (c.id.startsWith(`${q.b.id}:`)) cutInto(s, c, H);
    sheets[q.b ? "dark" : "zinc"].push(new ExtrudeGeometry(s, { depth: 2, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, z - 2));
  }
  if (sheets.dark.length) g.add(new Mesh(mergeGeometries(sheets.dark), DARK)); if (sheets.zinc.length) g.add(new Mesh(mergeGeometries(sheets.zinc), ZINC));
  const bars = Array.from({ length: f.m.he / 2 + 1 }, (_, k) => Math.min(H - 1, Math.max(1, H - k * 2 * HE)));
  g.add(new Mesh(mergeGeometries([...[-1, 1].flatMap((s) => [new BoxGeometry(SIDE, H, 2).translate(s * (FRONT - SIDE) / 2, H / 2, z - 1), new BoxGeometry(2, H, d).translate(s * (inner / 2 + 1), H / 2, 0)]), ...bars.map((y) => new BoxGeometry(inner, 2, d - 2).translate(0, y, -1))]), HULL));
  const at = Array.from({ length: f.m.he / 2 }, (_, k) => [k * 2 * HE + 6.35, (k + 1) * 2 * HE - 6.35]).flat().filter((y) => y < H);
  g.add(new Mesh(mergeGeometries([-1, 1].flatMap((s) => at.map((y) => new CylinderGeometry(4.5, 4.5, 2.4, 16).rotateX(Math.PI / 2).translate(s * 232.55, y, z + 1.2)))), SCREW));
  return g;
}
/** Rackblende mit echten Durchbrüchen, Vorderseite nach vorn. Ursprung: Mitte der Unterkante */
export function made(m: Extract<Make, { kind: "blende" }>): Group {
  const g = new Group(), H = m.he * HE, out = new Shape();
  out.moveTo(-FRONT / 2, 0); out.lineTo(FRONT / 2, 0); out.lineTo(FRONT / 2, H); out.lineTo(-FRONT / 2, H); out.closePath();
  for (const c of m.cutouts) cutInto(out, c, H);
  g.add(new Mesh(new ExtrudeGeometry(out, { depth: m.thick, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -m.thick / 2), PANEL));
  // Rackschrauben im Lochraster einer Höheneinheit: 6,35 mm ab Rand
  const at = H < 30 ? [H / 2] : [6.35, H - 6.35];
  g.add(new Mesh(mergeGeometries([-1, 1].flatMap((s) => at.map((y) => new CylinderGeometry(4.5, 4.5, 2.4, 16).rotateX(Math.PI / 2).translate(s * 232.55, y, m.thick / 2 + 1.2)))), SCREW));
  return g;
}

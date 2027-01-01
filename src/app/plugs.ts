// Stecker und Texte auf einer Rackblende in 3D: vorn die Form aus der Library (ohne sie die Zeichnung), dahinter der Steckerkörper nach Maß.
import { BoxGeometry, type BufferGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FRONT, HE, type Cutout, type Make } from "../core/make.ts";
import { fitsD, footprint, gridOf, stripTexts, type Connector, type Connectors, type Face, type Text } from "../core/panel.ts";
import { frontOf, isSys } from "../core/sysboxx.ts";
import type { Part } from "../core/plan.ts";
import { engraver, ready } from "./engraving.ts";
import { glyph, PAD, textureOf } from "./front.ts";
import { connectorForm } from "./forms.ts";
import { flat as merged } from "./kit.ts";

export interface Spot { x: number; y: number; con: string; mount?: "hinten"; turn?: true }
export interface Dress { he: number; spots: Spot[]; texts: Text[]; strip?: { w: number; h: number } }
/** Bestückung eines Teils, null ohne Stecker und Texte */
export function dressOf(p: Part, face?: Face): Dress | null {
  const m = p.make;
  if (m?.kind === "blende") { const spots = m.cutouts.flatMap((c) => (c.con ? [spotOf(c)] : [])), texts = m.texts ?? []; return spots.length || texts.length ? { he: m.he, spots, texts } : null; }
  if (p.model && "holes" in p.model && face?.plugs) { const g = gridOf(p.model.holes); return { he: p.model.holes[1], texts: [], spots: face.plugs.flatMap((q, k) => (q && g[k] ? [{ ...g[k], con: q.con, ...(q.mount ? { mount: q.mount } : {}) }] : [])) }; }
  if (isSys(p)) { const f = frontOf(p, face), spots = [...f.m.cutouts, ...f.fixed].flatMap((c) => (c.con ? [spotOf(c)] : [])); return spots.length ? { he: f.m.he, texts: [], spots } : null; }
  const s = isStrip(p) && face?.strip; return s ? { he: 0.5, spots: [], texts: stripTexts(s, HE / 2), strip: s } : null;
}
const spotOf = (c: Cutout): Spot => ({ x: c.x, y: c.y, con: c.con!, ...(c.mount ? { mount: c.mount } : {}), ...(c.turn ? { turn: c.turn } : {}) });
export const isStrip = (p: Part) => !!p.model && "kit" in p.model && p.model.kit.kind === "label";
/** Als Angaben einer Blende, für die 2D-Ansicht */
export type Blende = Extract<Make, { kind: "blende" }>;

const BODY = new MeshStandardMaterial({ color: 0x26282c, roughness: 0.7 }), FLANGE = new MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.6 }), SOCKET = new MeshStandardMaterial({ color: 0x5d6873, roughness: 0.5 }), PAPER = new MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.9 });
const skins = new WeakMap<HTMLImageElement, MeshStandardMaterial>();
const skin = (i: HTMLImageElement) => { let m = skins.get(i); if (!m) skins.set(i, m = new MeshStandardMaterial({ map: textureOf(i), roughness: 0.6, transparent: true, alphaTest: 0.05, depthWrite: false })); return m; };

/** `front` und `back`: Vorder- und Rückseite des Blechs. Unterkante bei y = 0, Mitte bei x = 0 */
export async function dressed(d: Dress, front: number, back: number, load: () => Promise<Connectors>, forms: () => Promise<unknown>): Promise<Group> {
  const g = new Group(), plastic = new Group(), H = d.he * HE, faces = new Map<HTMLImageElement, BufferGeometry[]>(), solid: BufferGeometry[] = [], flat: BufferGeometry[] = [], grey: BufferGeometry[] = [];
  const put = (img: HTMLImageElement | null, geo: BufferGeometry) => { if (img) (faces.get(img) ?? faces.set(img, []).get(img)!).push(geo); };
  if (d.spots.length) {
    const { connectors } = await load();
    await Promise.all(d.spots.map(async (s) => {
      const c = connectors[s.con]; if (!c || s.con === "open") return;
      const f = footprint(c), x = s.x - FRONT / 2, y = H - s.y, behind = s.mount === "hinten", rise = behind ? 0 : Math.min(3, c.b3d?.front?.flange ?? 2), w = f.w + 2 * PAD, h = f.h + 2 * PAD, turn = s.turn ? Math.PI / 2 : 0;
      const form = await connectorForm(s.con, c, behind, forms);
      if (form?.front) { const at = new Group(); at.add(form.front); at.position.set(x, y, front); at.rotation.z = turn; plastic.add(at); }
      const [a, b] = await Promise.all([form?.front ? null : glyph(s.con, c, "f", behind), s.con === "blank" ? null : glyph(s.con, c, "r", behind)]);
      if (rise && !form?.front) flat.push(new BoxGeometry(f.w - 0.6, f.h - 0.6, rise).rotateZ(turn).translate(x, y, front + rise / 2)); put(a, new PlaneGeometry(w, h).rotateZ(turn).translate(x, y, front + rise + 0.15)); if (s.con === "blank") return;
      const deep = c.b3d?.body?.depth ?? 22, r = c.b3d?.body, side = Math.min(f.w, f.h);
      if (form) {   // Körper und Buchse hinter dem Blech, gemessen ab der Vorderseite
        for (const q of form.parts) { const from = Math.max(q.r0, front - back + 0.1), long = q.r1 - from; if (long > 0.05) (q.m === "rear" ? grey : solid).push((q.d ? new CylinderGeometry(q.d / 2, q.d / 2, long, 24).rotateX(Math.PI / 2) : new BoxGeometry(q.w!, q.h!, long)).rotateZ(turn).translate(x, y, front - from - long / 2) as BufferGeometry); }
        put(b, new PlaneGeometry(w, h).rotateZ(-turn).rotateY(Math.PI).translate(x, y, front - form.end - 0.7)); return;
      }
      solid.push((r?.w && r.h ? new BoxGeometry(r.w, r.h, deep) : new CylinderGeometry((r?.d ?? side * 0.8) / 2, (r?.d ?? side * 0.8) / 2, deep, 24).rotateX(Math.PI / 2)).translate(x, y, back - deep / 2) as BufferGeometry);
      put(b, new PlaneGeometry(w, h).rotateZ(-turn).rotateY(Math.PI).translate(x, y, back - deep - 0.15));
    }));
  }
  const add = (list: BufferGeometry[], m: MeshStandardMaterial) => { if (list.length) g.add(new Mesh(mergeGeometries(list), m)); };
  add(solid, BODY); add(flat, FLANGE); add(grey, SOCKET);
  if (plastic.children.length) { const f = merged(plastic); f.traverse((o) => { o.name = "form"; o.raycast = () => {}; }); g.add(f); }
  for (const [img, list] of faces) add(list, skin(img));
  if (d.strip) add([new BoxGeometry(d.strip.w, Math.min(d.strip.h, H - 1), 0.4).translate(0, H / 2, front + 0.2)], PAPER);
  if (d.texts.length) { const t = await writing(d.texts, H, d.strip ? "#101216" : "#f1f3f5"); if (t) g.add(new Mesh(new PlaneGeometry(FRONT, H).translate(0, H / 2, front + (d.strip ? 0.5 : 0.1)), new MeshStandardMaterial({ map: t, roughness: 0.8, transparent: true, alphaTest: 0.05, depthWrite: false }))); }
  return g;
}
async function writing(texts: Text[], H: number, color: string): Promise<CanvasTexture | null> {
  if (!(await ready(texts))) return null;
  const k = Math.min(8, 4096 / FRONT, 4096 / H), c = document.createElement("canvas"), ctx = c.getContext("2d")!; c.width = Math.round(FRONT * k); c.height = Math.round(H * k); ctx.fillStyle = color;
  for (const t of texts) { const o = engraver.of(t); if (o) { ctx.setTransform(k, 0, 0, k, t.x * k, t.y * k); ctx.fill(new Path2D(o.d)); } }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Darf dieser Stecker hier sitzen? In fertigen Steckerfeldern nur, was in ein D-Loch passt */
export const allowed = (c: Connector, fixed: boolean) => c.type !== "open" && (!fixed || fitsD(c));

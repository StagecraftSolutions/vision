// Frontansichten der Library-Geräte als Bild. Den Zeichencode (public/assets/rackview.js und .css) teilen sich Library,
// Rack-Manufaktur und Vision: dort ändern, hier nur kopieren.
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
import { footprint, type Connector } from "../core/panel.ts";
import type { Part } from "../core/plan.ts";
import type { DeviceView } from "../core/wiring.ts";

declare global { interface Window { RackView?: { render(view: unknown, side: "f" | "r", o: { units: number; silver: boolean }): string; connector(key: string, con: unknown, side: "f" | "r"): string } } }
let tools: Promise<string> | null = null;
/** Lädt den Zeichencode beim ersten Gebrauch und liefert seine Stile */
const load = () => (tools ??= Promise.all([
  new Promise<void>((ok, no) => { const s = document.createElement("script"); s.src = "/assets/rackview.js"; s.onload = () => ok(); s.onerror = () => no(new Error("rackview.js")); document.head.append(s); }),
  fetch("/assets/rackview.css").then((r) => { if (!r.ok) throw new Error("rackview.css"); return r.text(); }),
]).then(([, css]) => css).catch((e) => { tools = null; throw e; }));

const images = new Map<string, Promise<HTMLImageElement | null>>(), textures = new WeakMap<HTMLImageElement, Texture>();
/** Als Bild statt als Element: So kann in den Daten nichts ausgeführt werden */
export function frontImage(url: string, p: Part, side: "f" | "r" = "f"): Promise<HTMLImageElement | null> {
  const key = `${side}:${url}`; let i = images.get(key);
  if (!i) images.set(key, i = draw(url, p, side).catch(() => { images.delete(key); return null; }));
  return i;
}
/** Gezeichnetes SVG als Bild in fester Größe. `box` ist der Ausschnitt in mm */
async function picture(svg: string, css: string, box: number[], W: number, H: number): Promise<HTMLImageElement> {
  const text = svg.replace(/viewBox="[^"]*"/, `viewBox="${box.join(" ")}" width="${W}" height="${H}" preserveAspectRatio="none"`)
    .replace(/(<svg[^>]*>)/, `$1<style>${css.replace(/&/g, "&amp;").replace(/</g, "&lt;")} svg.rv{width:${W}px;height:${H}px}</style>`);
  const img = new Image(W, H); img.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })); await img.decode(); return img;
}
const views = new Map<string, Promise<DeviceView>>();
/** Zeichenangaben einer Ansicht, für Vorder- und Rückseite nur einmal geladen */
export function viewData(url: string): Promise<DeviceView> {
  let v = views.get(url); if (!v) views.set(url, v = fetch(url).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return (await r.json()).view as DeviceView; }).catch((e) => { views.delete(url); throw e; })); return v;
}
async function draw(url: string, p: Part, side: "f" | "r"): Promise<HTMLImageElement | null> {
  const [css, view] = await Promise.all([load(), viewData(url)]);
  const [w, h] = p.size, k = Math.min(4, 2048 / w, 2048 / h), silver = !!(p.model && "view" in p.model && p.model.silver);
  const svg = window.RackView!.render(view, side, { units: Math.round(h / 22.225) / 2, silver }), at = svg && /viewBox="-1 -1 ([\d.]+) ([\d.]+)"/.exec(svg); if (!at) return null;
  return picture(svg, css, [0, 0, +at[1] - 2, +at[2] - 2], Math.round(w * k), Math.round(h * k));
}
/** Stecker ohne Blende dahinter, von vorn oder hinten gesehen. Das Bild zeigt den Flansch mit `PAD` mm Rand */
export const PAD = 3;
const glyphs = new Map<string, Promise<HTMLImageElement | null>>();
export function glyph(key: string, con: Connector, side: "f" | "r" = "f", behind = false): Promise<HTMLImageElement | null> {
  const id = `${key}|${side}|${behind}`; let g = glyphs.get(id);
  if (!g) glyphs.set(id, g = load().then((css) => {
    const f = footprint(con), w = f.w + 2 * PAD, h = f.h + 2 * PAD, k = Math.min(16, 1024 / Math.max(w, h));
    const svg = window.RackView!.connector(key, { ...con, mount: behind ? "r" : "f" }, side).replace(/<rect[^>]*class="pnl"[^>]*\/>/, ""); return picture(svg, css, [-w / 2, -h / 2, w, h], Math.round(w * k), Math.round(h * k));
  }).catch(() => { glyphs.delete(id); return null; }));
  return g;
}
export function textureOf(img: HTMLImageElement): Texture {
  let t = textures.get(img);
  if (!t) { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; textures.set(img, t); }
  return t;
}
export async function frontTexture(url: string, p: Part, side: "f" | "r" = "f"): Promise<Texture | null> { const img = await frontImage(url, p, side); return img && textureOf(img); }

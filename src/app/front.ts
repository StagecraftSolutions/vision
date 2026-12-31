// Frontansichten der Library-Geräte als Bild. Den Zeichencode (public/assets/rackview.js und .css) teilen sich Library,
// Rack-Manufaktur und Vision: dort ändern, hier nur kopieren.
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
import type { Part } from "../core/plan.ts";

declare global { interface Window { RackView?: { render(view: unknown, side: "f" | "r", o: { units: number; silver: boolean }): string } } }
let tools: Promise<string> | null = null;
/** Lädt den Zeichencode beim ersten Gebrauch und liefert seine Stile */
const load = () => (tools ??= Promise.all([
  new Promise<void>((ok, no) => { const s = document.createElement("script"); s.src = "/assets/rackview.js"; s.onload = () => ok(); s.onerror = () => no(new Error("rackview.js")); document.head.append(s); }),
  fetch("/assets/rackview.css").then((r) => { if (!r.ok) throw new Error("rackview.css"); return r.text(); }),
]).then(([, css]) => css).catch((e) => { tools = null; throw e; }));

const images = new Map<string, Promise<HTMLImageElement | null>>(), textures = new WeakMap<HTMLImageElement, Texture>();
/** Als Bild statt als Element: So kann in den Daten nichts ausgeführt werden */
export function frontImage(url: string, p: Part): Promise<HTMLImageElement | null> {
  let i = images.get(url);
  if (!i) images.set(url, i = draw(url, p).catch(() => { images.delete(url); return null; }));
  return i;
}
async function draw(url: string, p: Part): Promise<HTMLImageElement | null> {
  const [css, r] = await Promise.all([load(), fetch(url)]);
  if (!r.ok) throw new Error(String(r.status));
  const [w, h] = p.size, k = Math.min(4, 2048 / w, 2048 / h), W = Math.round(w * k), H = Math.round(h * k), silver = !!(p.model && "view" in p.model && p.model.silver);
  const svg = window.RackView!.render((await r.json()).view, "f", { units: Math.round(h / 22.225) / 2, silver });
  if (!svg) return null;
  const text = svg.replace(/viewBox="-1 -1 ([\d.]+) ([\d.]+)"/, (_, a, b) => `viewBox="0 0 ${a - 2} ${b - 2}" width="${W}" height="${H}" preserveAspectRatio="none"`)
    .replace(/(<svg[^>]*>)/, `$1<style>${css.replace(/&/g, "&amp;").replace(/</g, "&lt;")} svg.rv{width:${W}px;height:${H}px}</style>`);
  const img = new Image(W, H); img.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })); await img.decode();
  return img;
}
export async function frontTexture(url: string, p: Part): Promise<Texture | null> {
  const img = await frontImage(url, p); if (!img) return null;
  let t = textures.get(img);
  if (!t) { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; textures.set(img, t); }
  return t;
}

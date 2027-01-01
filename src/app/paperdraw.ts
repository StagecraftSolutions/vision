// Blätter aus src/core/paper.ts als SVG, für die Vorschau. Papier bleibt auch im dunklen Aussehen weiß
import { fitted, MM, textWidth, type Pic, type Sheet } from "../core/paper.ts";

const NS = "http://www.w3.org/2000/svg", INK = "#000000";   // look-ok: Tinte auf Papier, kein Teil der Oberfläche
const el = (tag: string, p: Record<string, string | number>) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(p)) e.setAttribute(k, String(v)); return e; };
/** Zeichnet ein Blatt. Bilder, die noch fehlen, tragen ihren Schlüssel in `data-src` */
export function draw(sheet: Sheet, pics: Map<string, Pic>, title: string): SVGSVGElement {
  const g = el("svg", { viewBox: `0 0 ${sheet.w} ${sheet.h}`, role: "img", "aria-label": title, class: "paper" }) as SVGSVGElement; g.style.aspectRatio = `${sheet.w} / ${sheet.h}`;
  for (const q of sheet.ops) {
    const o = q.t === "img" ? fitted(q, pics.get(q.src)) : q;
    if (o.t === "rect") g.append(el("rect", { x: o.x, y: o.y, width: o.w, height: o.h, fill: o.fill ?? "none", ...(o.c ? { stroke: o.c, "stroke-width": o.lw ?? 0.2 } : {}) }));
    else if (o.t === "line") g.append(el(o.close || o.fill ? "polygon" : "polyline", { points: o.p.map((p) => p.map((x) => Math.round(x * 100) / 100).join(",")).join(" "), fill: o.fill ?? "none", ...(o.w ? { stroke: o.c ?? INK, "stroke-width": o.w } : {}), ...(o.dash ? { "stroke-dasharray": o.dash } : {}) }));
    else if (o.t === "img") { const p = pics.get(o.src); g.append(el("image", { x: o.x, y: o.y, width: o.w, height: o.h, preserveAspectRatio: "none", ...(p ? { href: p.data } : { "data-src": o.src }) })); }
    else if (o.s.trim()) { const t = el("text", { x: o.x, y: o.y, "font-size": o.pt * MM, textLength: Math.max(0.01, textWidth(o.s, o.pt, !!o.b)), lengthAdjust: "spacingAndGlyphs", ...(o.c ? { fill: o.c } : {}), ...(o.b ? { "font-weight": 700 } : {}), ...(o.r ? { transform: `rotate(-90 ${o.x} ${o.y})` } : {}) }); t.textContent = o.s; g.append(t); }
  }
  return g;
}
/** Trägt Bilder nach, die inzwischen gezeichnet sind */
export function supply(host: Element, key: string, p: Pic) { for (const i of host.querySelectorAll(`image[data-src="${CSS.escape(key)}"]`)) { i.setAttribute("href", p.data); i.removeAttribute("data-src"); } }

// Fertigungsdaten einer Rackblende im Maßstab 1:1: DXF für Fräse und Laser, Bohrschablone als PDF. Ohne Browser nutzbar.
import type { Outline, Point } from "./engrave.ts";
import { EAR, FRONT, HE, holesOf, room, type Make } from "./make.ts";
import type { Text } from "./panel.ts";

type Blende = Extract<Make, { kind: "blende" }>;
/** Text mit Umriss */
export type Cut = { text: Text; shape: Outline };
/** Langlöcher in den Rackohren, 7 × 3,4 mm, Höhen im Lochraster der Höheneinheit */
export function ears(he: number): Point[] {
  const H = he * HE, ys = H >= HE * 0.9 ? [6.35, H - 6.35] : [H / 2]; for (let u = 1; u < he; u++) ys.push(u * HE - 6.35, u * HE + 6.35);
  return ys.filter((y) => y > 2 && y < H - 2).flatMap((y): Point[] => [[8, y], [FRONT - 8, y]]);
}
const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 8): Point[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const slot = ([x, y]: Point): Point[] => [...arc(x + 1.8, y, 1.7, -Math.PI / 2, Math.PI / 2), ...arc(x - 1.8, y, 1.7, Math.PI / 2, Math.PI * 1.5)];
const rect = (x: number, y: number, w: number, h: number): Point[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const n3 = (v: number) => String(Math.round(v * 1000) / 1000 + 0);

/**
 * DXF Fassung R12, Einheit mm, Nullpunkt links unten an der Blende. Ebenen: PANEL Außenkontur und Langlöcher, CUT Ausschnitte und Bohrungen,
 * ENGRAVE Texte als Umriss. `only` lässt die Ausschnitte weg, als eigene Datei für die Gravur.
 */
export function dxf(m: Blende, texts: Cut[], only = false): string {
  const H = m.he * HE, out: string[] = [], p = (...a: (string | number)[]) => { for (let i = 0; i < a.length; i += 2) out.push(String(a[i]), String(a[i + 1])); };
  const poly = (pts: Point[], layer: string) => { p(0, "POLYLINE", 8, layer, 66, 1, 70, 1, 10, 0, 20, 0, 30, 0); for (const [x, y] of pts) p(0, "VERTEX", 8, layer, 10, n3(x), 20, n3(H - y), 30, 0); p(0, "SEQEND", 8, layer); };
  const layers: [string, number][] = [["PANEL", 8], ...(only ? [] : [["CUT", 1] as [string, number]]), ...(texts.length ? [["ENGRAVE", 5] as [string, number]] : [])];
  p(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 4, 9, "$EXTMIN", 10, 0, 20, 0, 30, 0, 9, "$EXTMAX", 10, n3(FRONT), 20, n3(H), 30, 0, 0, "ENDSEC");
  p(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, "0.0", 0, "ENDTAB", 0, "TABLE", 2, "LAYER", 70, layers.length);
  for (const [name, color] of layers) p(0, "LAYER", 2, name, 70, 0, 62, color, 6, "CONTINUOUS");
  p(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES"); poly(rect(FRONT / 2, H / 2, FRONT, H), "PANEL"); for (const e of ears(m.he)) poly(slot(e), "PANEL");
  if (!only) for (const c of m.cutouts) for (const q of holesOf(c)) { const x = c.x + (q.x ?? 0), y = c.y + (q.y ?? 0); if (q.t === "r") poly(rect(x, y, q.w!, q.h!), "CUT"); else p(0, "CIRCLE", 8, "CUT", 10, n3(x), 20, n3(H - y), 30, 0, 40, n3(q.d! / 2)); }
  for (const { text: t, shape } of texts) for (const l of shape.lines) poly(l.map(([x, y]) => [t.x + x, t.y + y]), "ENGRAVE");
  p(0, "ENDSEC", 0, "EOF"); return `${out.join("\r\n")}\r\n`;
}

// ---------- PDF ----------
/** Zeichen der Kodierung WinAnsi, die in Latin-1 fehlen */
const WIN: Record<string, number> = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153 };
const latin = (s: string) => [...s].map((c) => { const k = WIN[c] ?? c.codePointAt(0)!; return k < 32 ? " " : k < 256 ? String.fromCharCode(k) : "?"; }).join("");
const PT = 72 / 25.4, de = (v: number) => (Math.round(v * 100) / 100).toLocaleString("de"), cutText = (q: { t: string; d?: number; w?: number; h?: number }) => (q.t === "r" ? `${de(q.w!)} × ${de(q.h!)}` : `Ø ${de(q.d!)}`);
/** Bohrschablone als eine Seite in Originalgröße, mit Kontrollmaß und Maßliste. Liefert die Bytes als Zeichenkette (Latin-1) */
export function drillPdf(m: Blende, title: string, texts: Cut[]): string {
  const M = 12, H = m.he * HE, list = [...m.cutouts].sort((a, b) => a.x - b.x || a.y - b.y), top = M + 22, W = FRONT + 2 * M, tall = top + H + 10 + Math.ceil(list.length / 2) * 3.6 + M, c: string[] = [];
  // Zeichnung in mm von oben, im PDF zählt y von unten in Punkt
  const X = (x: number) => n3(x * PT), Y = (y: number) => n3((tall - y) * PT), pen = (mm: number, dash = 0) => c.push(`${n3(mm * PT)} w [${dash ? n3(dash * PT) : ""}] 0 d`);
  const poly = (pts: Point[], closed = true) => c.push(`${pts.map(([x, y], i) => `${X(x)} ${Y(y)} ${i ? "l" : "m"}`).join(" ")} ${closed ? "s" : "S"}`), line = (x: number, y: number, x2: number, y2: number) => poly([[x, y], [x2, y2]], false), circle = (x: number, y: number, r: number) => poly(arc(x, y, r, 0, Math.PI * 2, 72));
  const write = (s: string, x: number, y: number, pt: number, bold = false) => c.push(`BT /${bold ? "B" : "F"} ${pt} Tf ${X(x)} ${Y(y)} Td (${latin(s).replace(/[\\()]/g, "\\$&")}) Tj ET`);
  write(title, M, M + 2, 11, true);
  write("Bohrschablone 1:1, Vorderseite. Maße in mm ab linker Blendenkante und Oberkante. Mit „Tatsächliche Größe“ (100 %) drucken und am Kontrollmaß prüfen.", M, M + 7, 7.5);
  pen(0.3); line(M, M + 12, M + 100, M + 12); for (const x of [0, 100]) line(M + x, M + 10.5, M + x, M + 13.5); write("Kontrollmaß 100 mm", M + 102, M + 13, 7.5);
  pen(0.25); poly(rect(M + FRONT / 2, top + H / 2, FRONT, H)); for (const [x, y] of ears(m.he)) poly(slot([M + x, top + y])); pen(0.25, 1.2); for (const x of [EAR, FRONT - EAR]) line(M + x, top, M + x, top + H);
  list.forEach((o, i) => {
    const x = M + o.x, y = top + o.y, holes = holesOf(o), [w, h] = room(o), name = o.name ?? (o.type === "d" ? "D-Loch" : o.type === "rund" ? "Rund" : "Eckig");
    pen(0.15); line(x - 3, y, x + 3, y); line(x, y - 3, x, y + 3); pen(0.3);
    for (const q of holes) if (q.t === "r") poly(rect(x + (q.x ?? 0), y + (q.y ?? 0), q.w!, q.h!)); else circle(x + (q.x ?? 0), y + (q.y ?? 0), q.d! / 2);
    pen(0.1, 0.8); poly(rect(x, y, w, h)); write(String(i + 1), x - w / 2 + 0.8, y - h / 2 + 2.6, 5.5);
    const small = holes.filter((q) => q.t === "h"); write(`${i + 1}: ${name}${o.label ? ` „${o.label}“` : ""}, x ${de(o.x)} / y ${de(o.y)}, ${holes.filter((q) => q.t !== "h").map(cutText).join(", ")}${small.length ? `, ${small.length} × Ø ${de(small[0].d!)}` : ""}`, M + (i % 2) * (FRONT / 2), top + H + 7 + Math.floor(i / 2) * 3.6, 6);
  });
  pen(0.1); for (const { text: t, shape } of texts) for (const l of shape.lines) poly(l.map(([a, b]) => [M + t.x + a, top + t.y + b]));
  const body = c.join("\n"), font = (b: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${b} /Encoding /WinAnsiEncoding >>`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(W * PT)} ${n3(tall * PT)}] /Contents 4 0 R /Resources << /Font << /F 5 0 R /B 6 0 R >> >> >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, font(""), font("-Bold")];
  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"; const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), xref = out.length;
  return `${out}xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}
export const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

// Papier: Zeichenbefehle in mm, aus denen die Vorschau und das PDF entstehen. Beide sehen deshalb gleich aus. Ohne Browser nutzbar.
import { latin } from "./drill.ts";

export type Op =
  | { t: "text"; x: number; y: number; s: string; pt: number; b?: true; c?: string; /** gegen den Uhrzeigersinn */ r?: 90 }
  | { t: "line"; p: [number, number][]; w: number; c?: string; dash?: number; close?: true; fill?: string }
  | { t: "rect"; x: number; y: number; w: number; h: number; fill?: string; c?: string; lw?: number }
  | { t: "img"; x: number; y: number; w: number; h: number; src: string };
/** JPEG als Data-URI mit Breite und Höhe in Bildpunkten */
export interface Pic { data: string; w: number; h: number }
export interface Sheet { w: number; h: number; ops: Op[] }

/** Breiten von Helvetica und Helvetica Bold in WinAnsi ab Zeichen 32, je zwei Stellen zur Basis 36, in Tausendsteln der Schriftgröße */
const W = ["7q7q9vfgfgopij5b9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg7q7qg8g8g8fgs7ijijk2k2ijgzlmk27qdwijfgn5k2lmijlmk2ijgzk2ijq8ijijgz7q7q7qd1fg99fgfgdwfgfg7qfgfg6666dw66n5fgfgfgfg99dw7qfgdwk2dwdwdw9a789ag89qfg9q66fg99rsfgfg99rsij99rs9qgz9q9q666699999qfgrs99rsdw99q89qdwij7q99fgfgfgfg78fg99khaafgg899kh99b4g8999999fgex7q9999a5fgn6n6n6gzijijijijijijrsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopdwfgfgfgfg7q7q7q7qfgfgfgfgfgfgfgg8gzfgfgfgfgdwfgdw", "7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg89qfg9q7qfgdwrsfgfg99rsij99rs9qgz9q9q7q7qdwdw9qfgrs99rsfg99q89qdwij7q99fgfgfgfg7sfg99khaafgg899kh99b4g8999999gzfg7q9999a5fgn6n6n6gzk2k2k2k2k2k2rsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopfgfgfgfgfg7q7q7q7qgzgzgzgzgzgzgzg8gzgzgzgzgzfggzfg"];
const WIDTH = W.map((s) => Array.from({ length: s.length / 2 }, (_, i) => parseInt(s.slice(i * 2, i * 2 + 2), 36)));
/** mm je Punkt */
export const MM = 25.4 / 72;
/** Breite eines Textes in mm */
export function textWidth(s: string, pt: number, bold = false): number { const l = latin(s), w = WIDTH[+bold]; let n = 0; for (let i = 0; i < l.length; i++) n += w[l.charCodeAt(i) - 32] ?? 0; return (n / 1000) * pt * MM; }

export interface Span { s: string; b: boolean }
export interface Row { spans: { s: string; b: boolean; x: number }[]; w: number }
/** `**fett**` in Stücke zerlegt */
export function spansOf(s: string, bold = false): Span[] { return s.split("**").map((x, i) => ({ s: x, b: bold || i % 2 === 1 })).filter((x) => x.s); }
/** Umbruch auf eine Breite in mm. Zu lange Wörter werden geteilt */
export function wrap(s: string, width: number, pt: number, bold = false): Row[] {
  const out: Row[] = [];
  for (const line of s.split("\n")) {
    let row: Row = { spans: [], w: 0 }, gap = 0; const end = () => { out.push(row); row = { spans: [], w: 0 }; gap = 0; };
    const put = (s: string, b: boolean) => { const last = row.spans.at(-1), w = textWidth(s, pt, b), x = row.w + gap; if (last && last.b === b) last.s += (gap ? " " : "") + s; else row.spans.push({ s, b, x }); row.w = x + w; gap = 0; };
    for (const { s: part, b } of spansOf(line, bold)) for (const [k, word] of part.split(" ").entries()) {
      if (k) gap = textWidth(" ", pt, b); if (!word) continue; let left = word;
      if (row.w && row.w + gap + textWidth(left, pt, b) > width) end();
      while (textWidth(left, pt, b) > width && left.length > 1) { let n = left.length - 1; while (n > 1 && textWidth(left.slice(0, n), pt, b) > width) n--; put(left.slice(0, n), b); end(); left = left.slice(n); }
      put(left, b);
    }
    end();
  }
  return out;
}
/** Kürzt eine Zeile mit „…“ */
export function clip(s: string, width: number, pt: number, bold = false): string { if (textWidth(s, pt, bold) <= width) return s; let n = s.length; while (n > 0 && textWidth(`${s.slice(0, n).trimEnd()}…`, pt, bold) > width) n--; return n ? `${s.slice(0, n).trimEnd()}…` : ""; }

/** Breite und Höhe eines JPEG aus seinem Kopf */
export function jpeg(data: string): Pic | null {
  let b = ""; try { b = raw(data); } catch { return null; } const at = (i: number) => b.charCodeAt(i), two = (i: number) => at(i) * 256 + at(i + 1); if (two(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 < b.length;) { if (at(i) !== 0xff) { i++; continue; } const t = at(i + 1); if (t >= 0xc0 && t <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(t)) return { data, h: two(i + 5), w: two(i + 7) }; i += t >= 0xd0 && t <= 0xd9 ? 2 : 2 + two(i + 2); }
  return null;
}
/** Bilder ohne festen Ausschnitt (Logo, eigene Bilder) behalten im Rahmen ihr Seitenverhältnis */
export function fitted(o: Extract<Op, { t: "img" }>, p: Pic | undefined): Extract<Op, { t: "img" }> {
  if (!p || !/^(logo|frei):/.test(o.src)) return o; const k = Math.min(o.w / p.w, o.h / p.h), w = p.w * k, h = p.h * k, side = o.src.startsWith("logo:left") ? 0 : o.src.startsWith("logo:right") ? 1 : 0.5;
  return { ...o, x: o.x + (o.w - w) * side, y: o.y + (o.h - h) / 2, w, h };
}

const PT = 72 / 25.4, n3 = (v: number) => String(Math.round(v * 1000) / 1000 + 0);
const rgb = (c: string) => [1, 3, 5].map((k) => n3(parseInt(c.slice(k, k + 2), 16) / 255)).join(" ");
const INK = "#000000";
/** Bytes als Zeichenkette in Stücken, damit auch große Bilder gehen */
const raw = (uri: string) => atob(uri.slice(uri.indexOf(",") + 1));
/** PDF aus Blättern. Ergebnis sind die Bytes als Zeichenkette (Latin-1), `bytes` aus drill.ts macht daraus eine Datei */
export function pdf(sheets: Sheet[], pics: Map<string, Pic>, title: string): string {
  const names = [...new Set(sheets.flatMap((s) => s.ops.flatMap((o) => (o.t === "img" && pics.has(o.src) ? [o.src] : []))))], no = new Map(names.map((n, i) => [n, i])), esc = (s: string) => latin(s).replace(/[\\()]/g, "\\$&");
  const body = (s: Sheet) => {
    const X = (x: number) => n3(x * PT), Y = (y: number) => n3((s.h - y) * PT), c: string[] = [];
    for (const q of s.ops) {
      const o = q.t === "img" ? fitted(q, pics.get(q.src)) : q;
      if (o.t === "text") { if (o.s) c.push(`BT /${o.b ? "B" : "F"} ${n3(o.pt)} Tf ${rgb(o.c ?? INK)} rg ${o.r ? `0 1 -1 0 ${X(o.x)} ${Y(o.y)} Tm` : `${X(o.x)} ${Y(o.y)} Td`} (${esc(o.s)}) Tj ET`); }
      else if (o.t === "rect") c.push(`${o.fill ? `${rgb(o.fill)} rg ` : ""}${o.c ? `${rgb(o.c)} RG ${n3((o.lw ?? 0.2) * PT)} w [] 0 d ` : ""}${X(o.x)} ${Y(o.y + o.h)} ${n3(o.w * PT)} ${n3(o.h * PT)} re ${o.fill && o.c ? "B" : o.fill ? "f" : "S"}`);
      else if (o.t === "line") c.push(`${o.fill ? `${rgb(o.fill)} rg ` : ""}${rgb(o.c ?? INK)} RG ${n3(o.w * PT)} w [${o.dash ? n3(o.dash * PT) : ""}] 0 d ${o.p.map(([x, y], i) => `${X(x)} ${Y(y)} ${i ? "l" : "m"}`).join(" ")} ${o.fill ? (o.w ? "b" : "f") : o.close ? "s" : "S"}`);
      else if (no.has(o.src)) c.push(`q ${n3(o.w * PT)} 0 0 ${n3(o.h * PT)} ${X(o.x)} ${Y(o.y + o.h)} cm /I${no.get(o.src)} Do Q`);
    }
    return c.join("\n");
  };
  const first = 6, image = (i: number) => first + i, page = (i: number) => first + names.length + 2 * i, font = (b: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${b} /Encoding /WinAnsiEncoding >>`, stream = (head: string, data: string) => `<< ${head}/Length ${data.length} >>\nstream\n${data}\nendstream`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R /Lang (de) /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>", `<< /Type /Pages /Kids [${sheets.map((_, i) => `${page(i)} 0 R`).join(" ")}] /Count ${sheets.length} >>`, font(""), font("-Bold"), `<< /Title (${esc(title)}) /Producer (Vision) >>`,
    ...names.map((n) => { const p = pics.get(n)!; return stream(`/Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `, raw(p.data)); }),
    ...sheets.flatMap((s, i) => [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(s.w * PT)} ${n3(s.h * PT)}] /Contents ${page(i) + 1} 0 R /Resources << /Font << /F 3 0 R /B 4 0 R >>${names.length ? ` /XObject << ${names.map((_, k) => `/I${k} ${image(k)} 0 R`).join(" ")} >>` : ""} >> >>`, stream("", body(s))])];
  const parts = ["%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"]; let at = parts[0].length; const xref = objs.map((o, i) => { const s = `${i + 1} 0 obj\n${o}\nendobj\n`, p = at; parts.push(s); at += s.length; return p; });
  parts.push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${xref.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${at}\n%%EOF\n`);
  return parts.join("");
}

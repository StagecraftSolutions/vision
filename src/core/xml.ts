// XML lesen und schreiben, so viel wie MVR und GDTF brauchen. Keine Entitäten von außen.
export interface Node { tag: string; at: Record<string, string>; kids: Node[]; text: string }

const ENT: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const plain = (t: string) => t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|lt|gt|amp|quot|apos);/gi, (_, e: string) => ENT[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1))));
export const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DEEP = 200;

/** Wirft `bad`, wenn die Klammerung nicht stimmt */
export function parse(s: string, bad: string): Node {
  const root: Node = { tag: "", at: {}, kids: [], text: "" }, way = [root];
  for (const m of s.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!(?!-|\[)[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const top = way.at(-1)!;
    if (m[1] !== undefined) top.text += m[1]; else if (m[6]) top.text += plain(m[6]);
    else if (m[2]) { if (way.length < 2 || top.tag !== m[2]) throw new Error(bad); way.pop(); }
    else if (m[3]) {
      const n: Node = { tag: m[3], at: Object.fromEntries([...m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => [a[1], plain(a[2] ?? a[3])])), kids: [], text: "" };
      top.kids.push(n); if (!m[5]) { way.push(n); if (way.length > DEEP) throw new Error(bad); }
    }
  }
  if (way.length !== 1) throw new Error(bad); return root;
}
const NAME = /^[\p{L}_][\p{L}\p{N}_.:-]*$/u;
/** Schreibt einen gelesenen Knoten wieder als XML. Was kein gültiger Name ist, fällt weg */
export function text(n: Node): string {
  if (!NAME.test(n.tag)) return ""; const at = Object.entries(n.at).filter(([k]) => NAME.test(k)).map(([k, v]) => ` ${k}="${esc(v)}"`).join(""), inner = n.kids.length ? n.kids.map(text).join("") : esc(n.text.trim());
  return inner ? `<${n.tag}${at}>${inner}</${n.tag}>` : `<${n.tag}${at}/>`;
}
/** Kurzform für neue Knoten, Angaben ohne Wert entfallen */
export const el = (tag: string, at: Record<string, string | number | undefined> = {}, ...kids: (string | false | undefined)[]): string => {
  const a = Object.entries(at).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${esc(String(v))}"`).join(""), inner = kids.filter(Boolean).join(""); return inner ? `<${tag}${a}>${inner}</${tag}>` : `<${tag}${a}/>`;
};
export const kids = (n: Node | undefined, tag?: string): Node[] => n?.kids.filter((c) => !tag || c.tag === tag) ?? [];
export const kid = (n: Node | undefined, ...path: string[]): Node | undefined => path.reduce<Node | undefined>((x, t) => x?.kids.find((c) => c.tag === t), n);
export const val = (n: Node | undefined, tag: string): string => kid(n, tag)?.text.trim() ?? "";
export const at = (n: Node | undefined, k: string): string => n?.at[k] ?? "";
export const num = (n: Node | undefined, k: string): number | null => { const v = parseFloat(at(n, k)); return Number.isFinite(v) ? v : null; };
export const all = (n: Node | undefined, out: Node[] = []): Node[] => { for (const c of n?.kids ?? []) { out.push(c); all(c, out); } return out; };

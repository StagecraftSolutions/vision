// MVR (My Virtual Rig, DIN SPEC 15801): Zip mit GeneralSceneDescription.xml für Lichtpulte und andere Planungsprogramme. Ohne Browser nutzbar.
// Achsen: MVR rechnet in mm mit Z nach oben und Y vom Publikum weg, Vision mit Y nach oben und Z zum Publikum. docs/mvr.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { strFromU8, strToU8, unzipSync, zipSync } from "three/addons/libs/fflate.module.js";
import { LAYERS, newId, type Item, type Part, type Vec3 } from "./plan.ts";
import { SIZE, type Mode } from "./patch.ts";

type Parts = Record<string, Part>;
const FILE = "GeneralSceneDescription.xml", MAXSIZE = 60e6;
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Feste UUID zu einer Kennung, damit ein Teil beim nächsten Austausch wiedererkannt wird */
export function uuidOf(id: string): string {
  if (UUID.test(id)) return id.toLowerCase();
  let x = ""; for (let s = 0; s < 4; s++) { let a = 0x811c9dc5 ^ (s * 0x9e3779b1); for (let i = 0; i < id.length; i++) a = Math.imul(a ^ id.charCodeAt(i), 0x01000193) ^ (a >>> 13); x += ((Math.imul(a ^ (a >>> 16), 2654435761) ^ (a >>> 7)) >>> 0).toString(16).padStart(8, "0"); }
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-8${x.slice(17, 20)}-${x.slice(20, 32)}`;
}
const C = new Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1), BACK = C.clone().invert(), num = (n: number) => String(+n.toFixed(6) || 0);
export function toMatrix(pos: Vec3, rot: Item["rot"] = [0, 0, 0, 1]): string {
  const m = C.clone().multiply(new Matrix4().compose(new Vector3(...pos), new Quaternion(...rot), new Vector3(1, 1, 1))).multiply(BACK), e = m.elements;
  return [0, 4, 8, 12].map((k) => `{${num(e[k])},${num(e[k + 1])},${num(e[k + 2])}}`).join("");
}
export function fromMatrix(m: Matrix4): { pos: Vec3; rot: Item["rot"] } {
  const p = new Vector3(), q = new Quaternion(); BACK.clone().multiply(m).multiply(C).decompose(p, q, new Vector3());
  return { pos: p.toArray().map((x) => Math.round(x * 10) / 10) as Vec3, rot: q.normalize().toArray().map((x) => +x.toFixed(6)) as Item["rot"] };
}
const matrix = (s: string): Matrix4 => {
  const v = [...s.matchAll(/\{([^}]*)\}/g)].map((x) => x[1].split(",").map(Number)); if (v.length < 4 || v.slice(0, 4).some((r) => r.length < 3 || r.some((n) => !Number.isFinite(n)))) return new Matrix4();
  return new Matrix4().set(v[0][0], v[1][0], v[2][0], v[3][0], v[0][1], v[1][1], v[2][1], v[3][1], v[0][2], v[1][2], v[2][2], v[3][2], 0, 0, 0, 1);
};
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** Farbe als CIE xyY und zurück */
export function toCie(hex: string): string { const [r, g, b] = [1, 3, 5].map((k) => lin(parseInt(hex.slice(k, k + 2), 16) / 255)), X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b, s = X + Y + Z || 1; return [X / s, Y / s, Y * 100].map((n) => n.toFixed(4)).join(","); }
export function fromCie(s: string): string | undefined {
  const [x, y, Y] = s.split(",").map(Number); if (![x, y, Y].every(Number.isFinite) || y <= 0 || Y <= 0) return;
  const X = (x / y), Z = (1 - x - y) / y, rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map((n) => Math.max(0, n)), top = Math.max(...rgb) || 1;
  return `#${rgb.map((n) => Math.round(Math.min(1, gam(n / top)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
/** Name wie bei GDTF: Hersteller@Modell. Der Hersteller ist das erste Wort des Namens */
export const specOf = (name: string) => `${name.replace(/[\\/:*?"<>|@]+/g, " ").trim().replace(/\s+/, "@")}.gdtf`;
export const isLamp = (p: Part) => !!p.beam || !!p.effect;

/** `models`: GLB je Teil, das keine Lampe ist, Schlüssel ist die Kennung des Teils. Gleiche Inhalte teilen sich über `file` eine Datei */
export function writeMvr(items: Item[], parts: Parts, models: { files: Map<string, Uint8Array>; of: Map<string, string> } = { files: new Map(), of: new Map() }): Uint8Array {
  const aims = new Map<string, Vec3>(), layers = new Map<string, string[]>(); let n = 0;
  for (const i of items) {
    const p = parts[i.part], head = `name="${esc(p.name)}" uuid="${uuidOf(i.id)}"`, at = `<Matrix>${toMatrix(i.pos, i.rot)}</Matrix>`, out = layers.get(LAYERS[p.layer]) ?? layers.set(LAYERS[p.layer], []).get(LAYERS[p.layer])!; n++;
    if (isLamp(p)) {
      const f = i.aim && uuidOf(`ziel ${i.aim.join()}`), a = i.patch; if (f) aims.set(f, i.aim!);
      out.push(`<Fixture ${head}>${at}<GDTFSpec>${esc(specOf(p.name))}</GDTFSpec><GDTFMode>${esc(a?.mode ?? "Default")}</GDTFMode>${f ? `<Focus>${f}</Focus>` : ""}<CastShadow>false</CastShadow>${a?.u && a.a ? `<Addresses><Address break="0">${(a.u - 1) * SIZE + a.a}</Address></Addresses>` : "<Addresses/>"}<FixtureID>${a?.no ?? ""}</FixtureID><UnitNumber>${n}</UnitNumber><FixtureTypeId>0</FixtureTypeId><CustomId>0</CustomId>${i.color ? `<Color>${toCie(i.color)}</Color>` : ""}</Fixture>`); continue;
    }
    const file = models.of.get(i.id), tag = p.docks.some((d) => d.system.startsWith("truss-")) ? "Truss" : "SceneObject";
    out.push(`<${tag} ${head}>${at}<Geometries>${file ? `<Geometry3D fileName="${esc(file)}"/>` : ""}</Geometries></${tag}>`);
  }
  if (aims.size) layers.set("Zielpunkte", [...aims].map(([id, p], k) => `<FocusPoint name="Ziel ${k + 1}" uuid="${id}"><Matrix>${toMatrix(p)}</Matrix><Geometries/></FocusPoint>`));
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<GeneralSceneDescription verMajor="1" verMinor="6" provider="StageCraft Vision" providerVersion="1">\n<Scene><AUXData/><Layers>\n${[...layers].map(([name, l]) => `<Layer name="${esc(name)}" uuid="${uuidOf(`ebene ${name}`)}"><ChildList>\n${l.join("\n")}\n</ChildList></Layer>`).join("\n")}\n</Layers></Scene>\n</GeneralSceneDescription>\n`;
  return zipSync({ [FILE]: strToU8(xml), ...Object.fromEntries([...models.files].map(([k, v]) => [k, [v, { level: 6 }] as [Uint8Array, { level: 6 }]])) });
}

interface Node { tag: string; at: Record<string, string>; kids: Node[]; text: string }
/** Kleiner XML-Leser ohne Entitäten von außen, reicht für MVR */
function xml(s: string): Node {
  const un = (t: string) => t.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e: string) => ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" })[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1))));
  const root: Node = { tag: "", at: {}, kids: [], text: "" }, way = [root];
  for (const m of s.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!(?!-|\[)[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const top = way.at(-1)!; if (m[1] !== undefined) top.text += m[1]; else if (m[6]) top.text += un(m[6]);
    else if (m[2]) { if (way.length < 2 || top.tag !== m[2]) throw new Error("Die MVR-Datei ist beschädigt."); way.pop(); }
    else if (m[3]) { const n: Node = { tag: m[3], at: Object.fromEntries([...m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => [a[1], un(a[2] ?? a[3])])), kids: [], text: "" }; top.kids.push(n); if (!m[5]) way.push(n); }
  }
  if (way.length !== 1) throw new Error("Die MVR-Datei ist beschädigt."); return root;
}
export interface Fixture { uuid: string; name: string; spec: string; mode: string; pos: Vec3; rot: Item["rot"]; aim?: Vec3; no?: number; u?: number; a?: number; color?: string }
export interface Rig { fixtures: Fixture[]; /** Alles andere in der Datei, wird nicht übernommen */ others: number }
export function readMvr(data: Uint8Array): Rig {
  let raw: Uint8Array | undefined; try { raw = Object.entries(unzipSync(data, { filter: (f) => f.name.split("/").pop() === FILE && f.originalSize < MAXSIZE }))[0]?.[1]; } catch { /* kein Zip */ }
  if (!raw) throw new Error("Das ist keine lesbare MVR-Datei."); const root = xml(strFromU8(raw)), rig: Rig = { fixtures: [], others: 0 }, focus = new Map<string, Vec3>(), want: [Fixture, string][] = [];
  const get = (n: Node, tag: string) => n.kids.find((k) => k.tag === tag)?.text.trim() ?? "";
  const walk = (n: Node, up: Matrix4) => { for (const k of n.kids) {
    if (!["Layer", "GroupObject", "Fixture", "SceneObject", "Truss", "Support", "VideoScreen", "Projector", "FocusPoint", "ChildList", "Layers", "Scene", "GeneralSceneDescription"].includes(k.tag)) continue;
    const own = k.kids.find((x) => x.tag === "Matrix"), at = own ? up.clone().multiply(matrix(own.text)) : up;
    if (k.tag === "FocusPoint") focus.set((k.at.uuid ?? "").toLowerCase(), fromMatrix(at).pos);
    else if (k.tag === "Fixture") {
      const adr = k.kids.find((x) => x.tag === "Addresses")?.kids.filter((x) => x.tag === "Address").sort((a, b) => +(a.at.break ?? 0) - +(b.at.break ?? 0))[0]?.text.trim() ?? "", split = adr.match(/^(\d+)\.(\d+)$/), abs = split ? (+split[1] - 1) * SIZE + +split[2] : +adr, no = parseInt(get(k, "FixtureID"), 10), color = fromCie(get(k, "Color"));
      const f: Fixture = { uuid: (k.at.uuid ?? "").toLowerCase(), name: k.at.name ?? "", spec: get(k, "GDTFSpec").replace(/\.gdtf$/i, "") || k.at.name || "Ohne Typ", mode: get(k, "GDTFMode"), ...fromMatrix(at), ...(no > 0 && no <= 99999 ? { no } : {}), ...(Number.isInteger(abs) && abs > 0 ? { u: Math.floor((abs - 1) / SIZE) + 1, a: ((abs - 1) % SIZE) + 1 } : {}), ...(color ? { color } : {}) };
      rig.fixtures.push(f); const t = get(k, "Focus").toLowerCase(); if (t) want.push([f, t]);
    } else if (["SceneObject", "Truss", "Support", "VideoScreen", "Projector"].includes(k.tag)) rig.others++;
    walk(k, at);
  } };
  walk(root, new Matrix4()); for (const [f, t] of want) { const a = focus.get(t); if (a) f.aim = a; } return rig;
}
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/@/g, " ").split(/[^a-z0-9]+/).filter(Boolean);
/** Passende Lampe zu einem GDTF-Namen: Alle Wörter ihres Namens müssen darin stehen, die mit den meisten gewinnt */
export function match(spec: string, lamps: Part[]): Part | undefined {
  const s = words(spec).join(""); return lamps.map((p) => ({ p, w: words(p.name) })).filter((x) => x.w.length > 0 && x.w.every((w) => s.includes(w))).sort((a, b) => b.w.join("").length - a.w.join("").length)[0]?.p;
}
/** Setzt die Lampen der Datei in den Plan. Bekannte werden an derselben Kennung erkannt und aktualisiert */
export function mergeRig(items: Item[], parts: Parts, rig: Rig, pick: (spec: string) => Part | undefined, modes: Map<string, Mode[]>): { added: Item[]; changed: number; skipped: number } {
  const known = new Map(items.filter((i) => isLamp(parts[i.part])).map((i) => [uuidOf(i.id), i])), out = { added: [] as Item[], changed: 0, skipped: 0 };
  for (const f of rig.fixtures) {
    const old = known.get(f.uuid), p = pick(f.spec); if (!old && !p) { out.skipped++; continue; }
    if (old?.locked) { out.skipped++; continue; }
    const i: Item = old ?? { id: UUID.test(f.uuid) && !items.some((x) => x.id === f.uuid) && !out.added.some((x) => x.id === f.uuid) ? f.uuid : newId(), part: p!.id, pos: f.pos, rot: f.rot }, was = JSON.stringify(i);
    i.pos = f.pos; i.rot = f.rot; if (f.aim) i.aim = f.aim; else delete i.aim; if (f.color) { if (!i.color || toCie(i.color) !== toCie(f.color)) i.color = f.color; }
    const m = (modes.get(i.part) ?? []).find((x) => x.name.toLowerCase() === f.mode.toLowerCase()), patch = { ...i.patch }; for (const k of ["no", "u", "a"] as const) { if (f[k]) patch[k] = f[k]; else delete patch[k]; } if (m) { patch.mode = m.name; patch.n = m.n; }
    if (Object.keys(patch).length) i.patch = patch; else delete i.patch;
    if (!old) { parts[p!.id] ??= p!; out.added.push(i); items.push(i); } else if (JSON.stringify(i) !== was) out.changed++;
  }
  return out;
}

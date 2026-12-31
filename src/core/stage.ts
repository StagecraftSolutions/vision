// Baut die Bühnenvorlagen: Dach aus der Library-Vorlage, dazu Podeste, Geländer, Treppe, Skirting, Licht und Ton.
// Aufruf über scripts/vorlagen.mjs, Ergebnis in public/vorlagen/.
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Plan, Quat, Vec3 } from "./plan.ts";
import { EXAMPLES, fromArticle, type Article } from "./parts.ts";
import { DROP } from "./gear.ts";

export type Size = "m" | "l";
interface Roof { parts: { article: string; pos: Vec3; rot: Quat }[]; open: { name: string; from: Vec3; to: Vec3 }[] }

/** Oberkante Bühne */
export const DECK = 1000;
const BLACK = /^hofkon_290_4/, CHORD = 120;
const S = {
  m: { name: "Bühne M: 7 × 5 m, Podeste 6 × 4 m", w: 6000, d: 4000, room: [16000, 14000, 7000], stairs: -1000, mid: -311, back: 700,
    midRow: [["wash", 2900], ["spot", 2200], ["blinder", 1500], ["wash", 700]], arri: [2600, 900], front: [1800], subs: [700, 2100], line: 4, tops: 1 },
  l: { name: "Bühne L: 9 × 7 m, Podeste 8 × 6 m", w: 8000, d: 6000, room: [18000, 17000, 7000], stairs: -2000, mid: -426, back: 1000,
    midRow: [["wash", 3900], ["spot", 3100], ["blinder", 2300], ["wash", 1500], ["spot", 700]], arri: [3700, 2200, 700], front: [2900, 1500], subs: [700, 2100, 3500], line: 6, tops: 2 },
} as const;

export function stage(size: Size, roof: Roof, articles: Article[]): Plan {
  const c = S[size], parts: Record<string, Part> = {}, items: Item[] = [], both = [-1, 1];
  const round = (q: Quaternion) => q.toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Quat;
  const part = (id: string): Part => {
    if (parts[id]) return parts[id];
    const a = articles.find((x) => x.id === id), p = EXAMPLES.find((x) => x.id === `form_${id}`) ?? (a && fromArticle(a));
    if (!p) throw new Error(`Teil fehlt: ${id}`);
    return (parts[p.id] = structuredClone(p));
  };
  const put = (id: string | Part, pos: Vec3, more: Partial<Item> = {}) => {
    const p = typeof id === "string" ? part(id) : (parts[id.id] = id);
    items.push({ id: `${size}${items.length + 1}`, part: p.id, pos: pos.map((x) => Math.round(x * 100) / 100 + 0) as Vec3, rot: [0, 0, 0, 1], ...more, ...(more.aim ? { aim: more.aim.map((x) => Math.round(x)) as Vec3 } : {}) });
  };
  const turn = (axis: Vec3, a: number) => round(new Quaternion().setFromAxisAngle(new Vector3(...axis), a));

  // Dach
  for (const p of roof.parts) put(p.article, p.pos, { rot: p.rot, ...(BLACK.test(p.article) ? { finish: "schwarz" as const } : {}) });
  for (const o of roof.open) {
    const a = new Vector3(...o.from), d = new Vector3(...o.to).sub(a), len = Math.round(d.length());
    put({ id: `form_planentraeger_${len}`, name: `Planenträger, ausgezogen auf ${(len / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`, layer: "traversen", size: [len, 50, 50], docks: [], rails: [], model: { shape: "tube" }, origin: "center", source: "beispiel", info: "Länge aus der Lage gerechnet, Artikel offen" },
      a.clone().addScaledVector(d, 0.5).toArray(), { rot: round(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), d.clone().normalize())) });
  }
  const o = roof.open[0], run = new Vector3(...o.to).sub(new Vector3(...o.from)), x0 = Math.abs(o.from[0]), corner = roof.parts[0].pos;   // corner: Steher hinten links
  const front = -corner[2], w = 2 * x0 + 290, len = Math.round(run.length()) + 300, slope = Math.atan2(run.y, run.z);
  put({ id: `form_plane_${w}x${len}`, name: `Dachplane, etwa ${(w / 1000).toFixed(1).replace(".", ",")} × ${(len / 1000).toFixed(1).replace(".", ",")} m`, layer: "dach", size: [w, 4, len], docks: [], rails: [], model: { shape: "sheet" }, origin: "center", source: "beispiel", info: "Größe angenommen" },
    [0, (o.from[1] + o.to[1]) / 2 + 30 * Math.cos(slope), (o.from[2] + o.to[2]) / 2 - 30 * Math.sin(slope)], { rot: turn([1, 0, 0], -slope) });

  // Bühne: 2 × 1 m, lange Seite quer
  const X = c.w / 2, Z = c.d / 2;
  for (let z = -Z + 500; z < Z; z += 1000) for (let x = -X + 1000; x < X; x += 2000) put("nivtec_podest_200x100", [x, DECK, z]);
  for (let x = -X + 1000; x < X; x += 2000) { put("nivtec_gelaender_100_185", [x, DECK, -Z + 20]); put("globaltruss_skirt_100_205", [x, 0, Z + 24 + ((x + X) % 4000 === 1000 ? 0 : 5)]); }
  for (let x = -X + 50; x <= X; x += (c.w - 100) / (c.w / 500)) put("klett", [x, DECK, Z]);
  const out = turn([0, 1, 0], Math.PI / 2);
  put("globaltruss_treppe_60_100", [X, 0, c.stairs], { rot: out });
  put("globaltruss_handlauf_links", [X, 0, c.stairs + 500], { rot: out }); put("globaltruss_handlauf_rechts", [X, 0, c.stairs - 500], { rot: out });

  // Licht. Alles hängt an unteren Gurten, Abstand zu den Traversenstößen mindestens 50 mm
  const high = Math.max(...roof.parts.filter((p) => p.article.includes("boxcorner")).map((p) => p.pos[1])), low = Math.min(...roof.parts.filter((p) => p.article.includes("boxcorner")).map((p) => p.pos[1])), midY = roof.parts.find((p) => Math.abs(p.pos[2] - c.mid) < 1 && p.article.startsWith("hofkon"))!.pos[1];
  for (let i = -4; i <= 4; i++) {
    const x = i * c.back, aura = i % 2 === 0;
    put(aura ? "mac_aura" : "azor_s2", [x, low - CHORD, corner[2] + CHORD], aura ? { color: "#3d6bff", aim: [x * 0.9, DECK, 0] } : { color: "#e8f1ff", aim: [x * 1.15, DECK, Z * 0.45] });
  }
  for (const s of both) for (const [kind, x] of c.midRow) {
    const look: Record<string, Partial<Item>> = { wash: { color: "#ff4fa0", aim: [s * x * 0.85, DECK, -Z * 0.4] }, spot: { color: "#ffffff", aim: [s * x * 0.35, DECK, -Z * 0.2] }, blinder: { color: "#ffcf8f", aim: [s * x * 1.2, 1500, front + 6000] } };
    put(kind, [s * x, midY - CHORD, c.mid + CHORD], look[kind]);
  }
  for (const s of both) {
    for (const x of c.arri) put("arri_l7c", [s * x, high - CHORD, front - CHORD], { color: "#fff0d8", aim: [s * x * 0.7, DECK + 1200, -Z * 0.15] });
    for (const x of c.front) put("blinder", [s * x, high - CHORD, front + CHORD], { color: "#ffcf8f", aim: [s * x * 1.2, 1500, front + 6000] });
  }

  // Ton: Bässe immer, an den Auslegern entweder Line-Array oder Topteile
  for (const s of both) {
    for (const x of c.subs) put("vio_s118", [s * x, 0, Z + 60 + 348]);
    const x = s * (x0 + 555), y = high - CHORD;
    const line = { option: { choice: "pa", value: 0 } }, tops = { option: { choice: "pa", value: 1 } };
    put("vio_flug", [x, y, front], line);
    // Bogen: jedes Element etwas stärker nach unten geneigt, Drehpunkt ist die Mitte der Fuge
    const at = new Vector3(x, y - DROP, front);
    for (let i = 0, a = 0; i < c.line; i++) {
      a += Math.min(i, 4) * 1; const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (a * Math.PI) / 180), half = new Vector3(0, -130, 0).applyQuaternion(q);
      put("vio_l208", at.add(half).toArray(), { ...line, rot: round(q) }); at.add(half);
    }
    for (let i = 0; i < c.tops; i++) put("vio_x206", [x + s * (c.tops === 1 ? 100 : -45 + i * 290), y, front - CHORD], { ...tops, rot: turn([0, 1, 0], c.tops === 1 ? 0 : s * (i ? 0.2 : -0.1)) });
  }
  return {
    format: "stagecraft-vision", version: 1, id: `vorlage-${size}`, name: c.name, updated: "2026-12-31T00:00:00.000Z",
    room: { width: c.room[0], depth: c.room[1], height: c.room[2] }, items, parts,
    choices: [{ id: "pa", name: "Beschallung an den Auslegern", options: ["Line-Array VIO L208", "Topteile VIO X206"], active: 0 }],
    notes: [
      "Planungsvorlage. Sie ersetzt keinen Standsicherheitsnachweis: Lasten, Ballast und Wind sind hier nicht geprüft.",
      "Angenommen: Nivtec-Podeste 2 × 1 m, Bühnenhöhe 1 m, Höhe der Spindelfüße, Länge der Planenträger, Zahl und Modell der nicht genannten Lampen und Lautsprecher.",
      "Ab 80 cm Bühnenhöhe gehören Diagonalen unter die Podeste. Sie sind nicht gezeichnet.",
    ],
  };
}

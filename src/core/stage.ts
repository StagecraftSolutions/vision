// Baut die Bühnenvorlagen: Dach aus der Library-Vorlage, dazu Podeste, Geländer, Treppe, Skirting, Licht und Ton.
// Aufruf über scripts/vorlagen.mjs, Ergebnis in public/vorlagen/.
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Plan, Quat, Vec3 } from "./plan.ts";
import { EXAMPLES, fromArticle, type Article } from "./parts.ts";
import { CHOICE, festival, NOTES } from "./festival.ts";
import { LOOK } from "./light.ts";
import { feet } from "./feet.ts";
import { hungBy, link as join, swing } from "./axes.ts";
import { controls, docksOf, hitchOf, setValue } from "./joints.ts";
import { attach, mates } from "./snap.ts";

export type Size = "m" | "l" | "f";
export interface Roof { parts: { article: string; pos: Vec3; rot: Quat }[]; open: { name: string; article: string; variant: string; from: Vec3; to: Vec3 }[] }

/** Oberkante Bühne */
export const DECK = 1000;
const SHACKLE = "greenpin_g4161_2000";
const STEELFLEX = "safetex_sx_steel_020_1m";
/** In Schwarz ausgeführt: Traversen, Eckaussteifungen, Doppelschellen */
const BLACK = /^(hofkon_290_4|hof_eckaussteifung|globaltruss_8231_b)/, CHORD = 120;
const MID = { wash: "cameo_zenit_w300", spot: "cameo_auro_spot_z300", blinder: "fos_blinder_uno_pro" };
const S = {
  m: { name: "Bühne M: 7 × 5 m, Podeste 6 × 4 m", w: 6000, d: 4000, room: [16000, 14000, 7000], stairs: -500, right: [850, 0, 1850], mid: -311, back: 700,
    midRow: [["wash", 2900], ["spot", 2200], ["blinder", 1500], ["wash", 700]], arri: [2600, 900], front: [1800], subs: [700, 2100], line: 4, tops: 1 },
  f: { name: "Festivalbühne: 12 × 10 m, Podeste 10 × 8 m", w: 10000, d: 8000, room: [24000, 26000, 11000], stairs: -2500, right: [850, 0, 1850, 1850, 1850], mid: 1600, back: 1000,
    midRow: [], arri: [4800, 2700, 900], front: [3800, 1800], subs: [700, 2100, 3500, 4900], line: 6, tops: 2 },
  l: { name: "Bühne L: 9 × 7 m, Podeste 8 × 6 m", w: 8000, d: 6000, room: [18000, 17000, 7000], stairs: -1500, right: [850, 0, 1850, 850, 850], mid: -426, back: 1000,
    midRow: [["wash", 3900], ["spot", 3100], ["blinder", 2300], ["wash", 1500], ["spot", 700]], arri: [3700, 2200, 700], front: [2900, 1500], subs: [700, 2100, 3500], line: 6, tops: 2 },
} as const;

/** Werkzeug für Vorlagen: Teile holen, setzen und der Reihe nach aneinanderstecken */
export function kit(prefix: string, articles: Article[]) {
  const parts: Record<string, Part> = {}, items: Item[] = [];
  const round = (q: Quaternion) => q.toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Quat;
  const part = (id: string): Part => {
    if (parts[id]) return parts[id];
    const a = articles.find((x) => x.id === id), p = EXAMPLES.find((x) => x.id === `form_${id}`) ?? (a && fromArticle(a));
    if (!p) throw new Error(`Teil fehlt: ${id}`);
    return (parts[p.id] = structuredClone(p));
  };
  const put = (id: string | Part, pos: Vec3, more: Partial<Item> = {}) => {
    const p = typeof id === "string" ? part(id) : (parts[id.id] = id);
    items.push({ id: `${prefix}${items.length + 1}`, part: p.id, pos: pos.map((x) => Math.round(x * 100) / 100 + 0) as Vec3, rot: [0, 0, 0, 1], ...more, ...(more.aim ? { aim: more.aim.map((x) => Math.round(x)) as Vec3 } : {}) });
  };
  const turn = (axis: Vec3, a: number) => round(new Quaternion().setFromAxisAngle(new Vector3(...axis), a));
  /** Steckt Teile nacheinander auf das zuletzt gesetzte und verbindet sie fest. `joints` nach Teil */
  const chain = (ids: string[], more: Partial<Item> = {}, joints: Record<string, Record<string, number>> = {}) => {
    const from = items.length - 1;
    for (const id of ids) {
      const last = items.at(-1)!, next: Item = { id: "neu", part: part(id).id, pos: [0, 0, 0], rot: [0, 0, 0, 1], ...(joints[id] ? { joints: joints[id] } : {}) }, pose = attach(next, last, [last], parts); if (!pose) throw new Error(`${id} passt nicht auf ${last.part}`);
      put(id, [0, 0, 0], { ...more, ...(joints[id] ? { joints: joints[id] } : {}), ...pose });
    }
    const set = items.slice(from); for (const m of mates(set, parts)) join(set, m, true);
  };
  return { parts, items, part, put, chain, turn, round };
}

export function stage(size: Size, roof: Roof, articles: Article[]): Plan {
  const c = S[size], both = [-1, 1], { parts, items, part, put, chain, turn, round } = kit(size, articles);
  // Dach
  for (const p of roof.parts) put(p.article, p.pos, { rot: p.rot, ...(BLACK.test(p.article) ? { finish: "schwarz" as const } : {}) });
  // Planenträger liegen mit Haken auf den Gurtrohren, ihr Rohr 60 mm darüber. Gezeichnet in der nötigen Länge
  const LIFT = 60;
  for (const o of roof.open) {
    const a = new Vector3(...o.from), d = new Vector3(...o.to).sub(a), len = Math.round(d.length()), up = new Vector3(0, d.z, -d.y).normalize().multiplyScalar(LIFT), base = articles.find((x) => x.id === o.article);
    put({ id: `form_${o.article}_${len}`, name: `${base ? `${base.name}, ausgezogen auf` : `${o.name},`} ${(len / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`, layer: "traversen", size: [len, 50, 50], docks: [], rails: [], model: { shape: "tube" }, origin: "center", source: "beispiel", info: "Länge zwischen den Rohrmitten aus der Lage gerechnet" },
      a.addScaledVector(d, 0.5).add(up).toArray(), { rot: round(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), d.clone().normalize())) });
  }
  const o = roof.open[0], run = new Vector3(...o.to).sub(new Vector3(...o.from)), x0 = Math.abs(o.from[0]), corner = roof.parts[0].pos;   // corner: Steher hinten links
  const front = -corner[2], w = 2 * x0 + 290, len = Math.round(run.length()) + 300, slope = Math.atan2(run.y, run.z);
  put({ id: `form_plane_${w}x${len}`, name: `Dachplane, etwa ${(w / 1000).toFixed(1).replace(".", ",")} × ${(len / 1000).toFixed(1).replace(".", ",")} m`, layer: "dach", size: [w, 4, len], docks: [], rails: [], model: { shape: "sheet" }, origin: "center", source: "beispiel", info: "Größe angenommen" },
    [0, (o.from[1] + o.to[1]) / 2 + (LIFT + 30) * Math.cos(slope), (o.from[2] + o.to[2]) / 2 - (LIFT + 30) * Math.sin(slope)], { rot: turn([1, 0, 0], -slope) });

  // Bühne: 2 × 1 m, lange Seite quer
  const X = c.w / 2, Z = c.d / 2;
  for (let z = -Z + 500; z < Z; z += 1000) for (let x = -X + 1000; x < X; x += 2000) put("nivtec_podest_200x100", [x, DECK, z]);
  for (let x = -X + 1000; x < X; x += 2000) put("globaltruss_skirt_100_205", [x, 0, Z + 24 + ((x + X) % 4000 === 1000 ? 0 : 5)]);
  for (let x = -X + 50; x <= X; x += (c.w - 100) / (c.w / 500)) put("klett", [x, DECK, Z]);
  const out = turn([0, 1, 0], Math.PI / 2);
  put("globaltruss_treppe_60_100", [X, 0, c.stairs], { rot: out });
  put("globaltruss_handlauf_links", [X, 0, c.stairs + 500], { rot: out }); put("globaltruss_handlauf_rechts", [X, 0, c.stairs - 500], { rot: out });

  // Geländer nach Aufbauanleitung: erst hinten, dann die Seiten. Pfosten stehen auf den Öffnungen 75 mm ab Kante
  const HOLE = 75, BESIDE = 45, black = { finish: "schwarz" as const }, posts: [number, number][] = [];
  const legsAt = new Set(feet(items, parts).map((f) => { const i = items.find((k) => k.id === f.item)!; return `${Math.round(i.pos[0] + f.at[0])}|${Math.round(i.pos[2] + f.at[1])}`; }));
  const link = (x: number, z: number, side: boolean) => put("nivtec_gelaenderverbinder_150", [x, DECK + 900, z], { ...black, ...(side ? { rot: out } : {}) });
  for (let x = -X + 1000; x < X; x += 2000) {
    put("nivtec_gelaender_100_185", [x, DECK, -Z + HOLE], black); posts.push([x - 925, -Z + HOLE], [x + 925, -Z + HOLE]);
    if (x + 1000 < X) link(x + 1000, -Z + HOLE, false);
  }
  for (const [s, rails] of [[-1, Array.from({ length: c.d / 2000 }, () => 1850)], [1, [...c.right]]] as const) {
    let z = -Z, before = false;
    for (const len of rails) {   // 0 = Lücke von 1 m für die Treppe
      if (len) {
        const x = s * (X - HOLE), a = z + HOLE, b = a + len, first = z === -Z, off = first ? s * BESIDE : 0;   // an der Ecke steht der Pfosten neben dem des hinteren Geländers, ohne eigenen Bolzen
        put(`nivtec_gelaender_100_${len / 10}`, [x + off / 2, DECK, (a + b) / 2], { ...black, rot: turn([0, 1, 0], Math.PI / 2 - Math.atan2(off, len)) });
        if (first) { put("nivtec_eck_gelaenderverbinder", [x + off / 2, DECK + 850, a], black); put("nivtec_eck_gelaenderverbinder", [x + off / 2, DECK + 220, a], { ...black, option: { choice: "ecke", value: 1 } }); }   // der zweite, untere ist einstellbar
        else posts.push([x, a]);
        posts.push([x, b]); if (before) link(x, z, true);
      }
      before = !!len; z += len ? len + 150 : 1000;
    }
  }
  for (const [x, z] of posts) {
    put("nivtec_gelaenderbolzen", [x, DECK, z], black);
    if (!legsAt.has(`${Math.round(x)}|${Math.round(z)}`)) put("nivtec_adapter_48", [x, DECK, z]);   // hier steht nach 4-2-2-1 kein Fuß
  }

  // Licht. Frontlicht sind ARRI 650 Plus, der obere Flügel hält Rückwand und Dach dunkel. Alles hängt an unteren Gurten, Abstand zu den Traversenstößen mindestens 50 mm
  const high = Math.max(...roof.parts.filter((p) => p.article.includes("boxcorner")).map((p) => p.pos[1])), low = Math.min(...roof.parts.filter((p) => p.article.includes("boxcorner")).map((p) => p.pos[1])), midY = roof.parts.find((p) => Math.abs(p.pos[2] - c.mid) < 1 && p.article.startsWith("hofkon"))!.pos[1];
  if (size === "f") festival({ put, turn }, DECK, Z);
  else for (let i = -4; i <= 4; i++) {
    const x = i * c.back, aura = i % 2 === 0;
    put(aura ? "martin_mac_aura" : "cameo_azor_s2", [x, low - CHORD, corner[2] + CHORD], aura ? { color: "#1f4dff", aim: [x * 0.9, DECK, 0], light: { zoom: 24 } } : { color: "#cfe4ff", aim: [x * 1.15, DECK, Z * 0.45], light: { dim: 70, zoom: 15, gobo: 2 } });
  }
  for (const s of both) for (const [kind, x] of c.midRow) {
    const look: Record<string, Partial<Item>> = { wash: { color: "#ff2f8f", aim: [s * x * 0.85, DECK, -Z * 0.4], light: { dim: 80 } }, spot: { aim: [s * x * 0.35, DECK, -Z * 0.2], light: { dim: 60, zoom: 18, gobo: 3 } }, blinder: { aim: [s * x * 1.2, 1500, front + 6000], light: { dim: 12 } } };
    put(MID[kind], [s * x, midY - CHORD, c.mid + CHORD], look[kind]);
  }
  for (const s of both) {
    for (const x of c.arri) put("arri_650_plus", [s * x, high - CHORD, front - CHORD], { light: { dim: 70, zoom: 40, doorUp: 75 }, aim: [s * x * 0.7, DECK + 1200, -Z * 0.15] });
    for (const x of c.front) put(MID.blinder, [s * x, high - CHORD, front + CHORD], { light: { dim: 12 }, aim: [s * x * 1.2, 1500, front + 6000] });
  }

  // Ton: Bässe immer, an den Auslegern entweder Line-Array oder Topteile
  for (const s of both) {
    for (const x of c.subs) put("dbtechnologies_vio_s118r", [s * x, 0, Z + 60 + 348]);
    const x = s * (x0 + 555), y = high - CHORD;
    const line = { option: { choice: "pa", value: 0 } }, tops = { option: { choice: "pa", value: 1 } };
    // Steelflex 1 m durch den Ausleger über beide Obergurte, daran Schäkel und Flugrahmen DRK-208 mit seinem Lastbügel im Loch nahe der Gehäusemitte
    const load = hitchOf(part(STEELFLEX), {})!.docks[0].origin, eyeY = high + CHORD + load[1];
    put(STEELFLEX, [x, high + CHORD, front - load[2]], { ...line, hitch: "durch" }); put(SHACKLE, [x, eyeY, front], { ...line, rot: round(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)) });
    // Der Lastbügel des Flugrahmens greift quer in den Schäkel, deshalb steht der Schäkel um 90° gedreht
    const pinY = eyeY + part(SHACKLE).docks.find((k) => k.id === "bolzen")!.origin[1];
    // Array an seinen Verbindungspunkten: vorn auf den Bolzen, hinten der Winkel (1, 2, 3, dann 4°). Vom Loch am Flugrahmen hängt die Neigung ab,
    // gewählt ist das, bei dem der Rahmen am ehesten waagerecht hängt. Schwerpunkt vereinfacht in der Gehäusemitte
    const drk = part("dbtechnologies_drk_208"), slot = controls(drk).find((k) => k.id === "flugpunkt")!, hook = items.at(-1)!;
    let best: { items: Item[]; tilt: number } | null = null;
    for (let w = slot.min; w <= slot.max; w += slot.step!) {
      const frame: Item = { id: "rahmen", part: drk.id, pos: [0, 0, 0], rot: [0, 0, 0, 1], joints: setValue(slot, {}, w) }, eye = docksOf(drk, frame).find((k) => k.id === "mitte")!.origin, set = [hook, frame];
      frame.pos = [x, pinY - eye[1], front - eye[2]];
      for (let i = 0; i < c.line; i++) { const m: Item = { id: `l${i}`, part: part("dbtechnologies_vio_l208").id, pos: [0, 0, 0], rot: [0, 0, 0, 1], ...(i < c.line - 1 ? { joints: { winkel: Math.min(i + 1, 4) } } : {}) }; Object.assign(m, attach(m, set.at(-1)!, set, parts)); set.push(m); }
      const now = swing("rahmen", set, parts); for (const i of set) Object.assign(i, now.get(i.id) ?? {});
      const hung = hungBy("rahmen", set, parts); if (!hung) continue;   // kippt um
      const tilt = Math.abs(hung.tilt); if (!best || tilt < best.tilt) best = { items: set.slice(1), tilt };
    }
    for (const { id: _, part: p, pos, rot, joints } of best!.items) put(p, pos, { ...line, rot, ...(joints && Object.values(joints).some(Boolean) ? { joints } : {}) });
    // Topteile im Schwenkbügel VB-2X6, der mit C-Klammer am unteren Gurt sitzt
    for (let i = 0; i < c.tops; i++) {
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), c.tops === 1 ? 0 : s * (i ? 0.16 : -0.1)), p = new Vector3(x + s * (c.tops === 1 ? 100 : -75 + i * 330), y, front - CHORD);
      const from = part("dbtechnologies_vb_2x6_haengend").docks[0].origin, to = part("dbtechnologies_vio_x206").docks.find((k) => k.id === "oben")!.origin;
      put("dbtechnologies_vb_2x6_haengend", p.toArray(), { ...tops, rot: round(q) });
      put("dbtechnologies_vio_x206", new Vector3(...from).sub(new Vector3(...to)).applyQuaternion(q).add(p).toArray(), { ...tops, rot: round(q) });
    }
  }
  // Demo neben der Bühne: links X206 im Schwenkbügel mit TV-Zapfen im Kurbelstativ, rechts X205 mit Boxenadapter auf dem Boxenstativ, ausgezogen und fest verbunden
  if (size !== "f") for (const [s, foot, up, ...rest] of [[-1, "manfrotto_087nwb", 140, "globaltruss_472", "dbtechnologies_vb_2x6_buegel", "dbtechnologies_vio_x206"], [1, "km_21436", 360, "dbtechnologies_sa_viox205", "dbtechnologies_vio_x205"]] as [number, string, number, ...string[]][]) {
    const stand = part(foot), high = controls(stand)[0], beside = { option: { choice: "stativ", value: 0 } };
    put(stand, [s * (x0 + 1900), 0, front + 500], { ...beside, joints: setValue(high, {}, up) });
    chain(rest, beside);
  }
  return {
    format: "stagecraft-vision", version: 1, id: `vorlage-${size}`, name: c.name, updated: "2026-12-31T00:00:00.000Z",
    room: { width: c.room[0], depth: c.room[1], height: c.room[2] }, items, parts,
    choices: [{ id: "pa", name: "Beschallung an den Auslegern", options: ["Line-Array VIO L208", "Topteile VIO X206"], active: 0 },
      size === "f" ? CHOICE : { id: "stativ", name: "Lautsprecher neben der Bühne", options: ["Auf Stativ, VIO X206 und X205", "Keine"], active: 0 },
      { id: "ecke", name: "Eckverbinder je Geländerecke", options: ["1 Stück", "2 Stück, wie in der Nivtec-Anleitung"], active: 0 }],
    ...(size === "f" ? { look: { ...LOOK, haze: 30 } } : {}),
    notes: size === "f" ? NOTES : [
      "Planungsvorlage. Sie ersetzt keinen Standsicherheitsnachweis: Lasten, Ballast und Wind sind hier nicht geprüft.",
      "Angenommen: Bühnenhöhe 1 m, Höhe der Spindelfüße, Zahl und Modell der nicht genannten Lampen, Lichtdaten der ARRI 650 Plus, Schäkel und C-Klammern der Lautsprecher.",
      "Das Line-Array hängt an einer Steelflex-Rundschlinge mit 1 m Nutzlänge, durch die Traverse über beide Obergurte gelegt. Zwischen den vorderen Stehern und den Auslegern sitzen keine Eckaussteifungen.",
      "Füße nach der Nivtec-Regel 4-2-2-1. Geländer hinten und an den Seiten mit 1 m Lücke an der Treppe, je hinterer Ecke ein Eckverbinder. Die Aufbauanleitung verlangt zwei, die Zahl ist oben einstellbar.",
      "Ab 80 cm Bühnenhöhe gehören Diagonalen unter die Podeste. Sie sind nicht gezeichnet.",
    ],
  };
}

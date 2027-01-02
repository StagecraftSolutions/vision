// Was die Festivalbühne von den Bühnen M und L unterscheidet: größeres Dach, LED-Wand, mehr Licht, Effekte. Podeste, Geländer und Ton baut stage.ts.
import type { Roof, kit } from "./stage.ts";
import type { Item, Quat, Vec3 } from "./plan.ts";

type Kit = ReturnType<typeof kit>;
/** Mitte der Steher, Höhe der hinteren Ecken, Lage der beiden Mitteltraversen */
const X = 6145, Z = 5145, LOW = 6647, HIGH = 7937, MID = [-2300, 1600], CHORD = 120, LIFT = 320;
/** Tor für die LED-Wand: eigene kurze Spannweite, weil die hintere Traverse über 12 m die Wand nicht tragen dürfte */
const GATE = { x: 3395, y: 5897, z: -4600 };
const UP: Quat = [0, 0, 0.707107, 0.707107], DEEP: Quat = [0, -0.707107, 0, 0.707107], FLAT: Quat = [0, 0, 0, 1];
const T = (n: number) => `hofkon_290_4_${n}`;

/** Dach 12 × 10 m im Licht. Füße, Ecken, Aussteifungen und Schellen sitzen wie in der Library-Vorlage `l`, nur weiter außen und höher */
export function festivalRoof(l: Roof): Roof {
  const parts: Roof["parts"] = [], add = (article: string, pos: Vec3, rot: Quat = FLAT) => { parts.push({ article, pos, rot }); };
  /** Traversen von a nach b hintereinander, entlang x, y oder z */
  const run = (lengths: number[], from: Vec3, axis: 0 | 1 | 2) => { const at: Vec3 = [...from]; for (const n of lengths) { at[axis] += n / 2; add(T(n), [...at], [FLAT, UP, DEEP][axis]); at[axis] += n / 2; } };
  const corner = l.parts.find((p) => p.article.includes("boxcorner"))!.pos, [lx, ly, lz] = corner.map(Math.abs), top = Math.max(...l.parts.map((p) => p.pos[1]));
  for (const p of l.parts) {
    if (/^hofkon_290_4_\d+$/.test(p.article)) continue;
    const [x, y, z] = p.pos, sx = Math.sign(x), sz = Math.sign(z), wide = sx * (X - lx) + x;
    if (p.article === "globaltruss_8231_b") { const own = l.parts.find((q) => q.article === "hofkon_290_4_2000" && Math.abs(q.pos[1] - ly - LIFT) < 1)!.pos[2]; for (const m of MID) add(p.article, [wide, y + LOW - ly, z - own + m], p.rot); }
    else add(p.article, [wide, y < 1000 ? y : y > ly + 1 ? y - top + HIGH : y + LOW - ly, sz * (Z - lz) + z], p.rot);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) run([750, 3000, 2500], [sx * X, 252, sz * Z], 1);
    run([2500, 2500, 2500, 2500], [sx * X, LOW, -5000], 2); run([1000], [sx * X, LOW + 145, Z], 1);
  }
  run([3000, 3000, 3000, 3000], [-6000, LOW, -Z], 0); run([3000, 3000, 3000, 3000], [-6000, HIGH, Z], 0);
  for (const z of MID) run([2500, 2500, 2500, 2500, 2500], [-6250, LOW + LIFT, z], 0);
  const open = Array.from({ length: 9 }, (_, i) => { const x = Math.round(-X + (i * X) / 4); return { name: "Dachträger, Modell offen", article: "dachtraeger", variant: "mitte", from: [x, LOW + CHORD, -Z + CHORD] as Vec3, to: [x, HIGH + CHORD, Z - CHORD] as Vec3 }; });
  return { parts, open };
}

const BLUE = "#1438ff", PINK = "#ff1f8f", CYAN = "#00c8ff", AMBER = "#ff8a1f", WHITE = "#ffffff";
/** Licht, LED-Wand und Effekte. `deck` ist die Oberkante der Bühne, `D` ihre halbe Tiefe */
export function festival({ put, turn }: Pick<Kit, "put" | "turn">, deck: number, D: number): void {
  const both = [-1, 1], y = LOW + LIFT - CHORD, black: Partial<Item> = { finish: "schwarz" };
  // Hintere Mitteltraverse: abwechselnd MAC Aura und AZOR S2. Die Spots fächern über das Publikum, die Washer färben die Bühne
  for (let i = -5; i <= 5; i++) {
    const x = i * 1000, z = MID[0] + CHORD;
    if (i % 2) put("martin_mac_aura", [x, y, z], { color: Math.abs(i) === 3 ? PINK : BLUE, aim: [x * 0.8, deck, 600], light: { dim: 80, zoom: 34 } });
    else put("cameo_azor_s2", [x, y, z], { color: i % 4 ? CYAN : WHITE, aim: [x * 2.2, 7500, 16000], light: { dim: 60, zoom: 6, ...(i % 4 ? {} : { gobo: 2, goboSpin: 12 }) } });
  }
  // Vordere Mitteltraverse: ZENIT W300, AURO SPOT Z300 und PIX Strobe
  const front = MID[1] + CHORD;
  for (const s of both) {
    for (const [x, color] of [[5300, AMBER], [2700, PINK]] as const) put("cameo_zenit_w300", [s * x, y, front], { color, aim: [s * x * 0.7, deck, -1200], light: { dim: 70 } });
    for (const [x, gobo] of [[4500, 3], [1800, 1]] as const) put("cameo_auro_spot_z300", [s * x, y, front], { color: CYAN, aim: [-s * x * 0.35, deck, -900], light: { dim: 65, zoom: 18, gobo } });
    for (const x of [3500, 900]) put("eurolite_led_ip_pix_strobe_mk2", [s * x, y, front], { color: BLUE, aim: [s * x, deck, -2600], light: { dim: 35 } });
    // ZENIT W600 SMD an den Seiten, innen am unteren Gurt
    for (const [z, color] of [[-1300, BLUE], [3300, PINK]] as const) put("cameo_zenit_w600_smd", [s * (X - CHORD), LOW - CHORD, z], { rot: turn([0, 1, 0], Math.PI / 2), color, aim: [s * 1200, deck, z - 700], light: { dim: 45 } });
  }
  // Tor für die LED-Wand, dahinter bleibt die hintere Dachtraverse frei
  const g = GATE, t = (n: number, pos: Vec3, rot: Quat = FLAT) => put(T(n), pos, { rot, ...black });
  for (const s of both) { put("unterlegholz_300_300_30", [s * g.x, 0, g.z]); put("hofkon_290_4_spindelaufnahme", [s * g.x, 30, g.z]); t(3000, [s * g.x, 1752, g.z], UP); t(2500, [s * g.x, 4502, g.z], UP); put("hofkon_290_4_xhd_boxcorner", [s * g.x, g.y, g.z], { rot: UP, ...black }); }
  for (const [n, x] of [[750, -2875], [2500, -1250], [2500, 1250], [750, 2875]]) t(n, [x, g.y, g.z]);
  /** Bahn aus zwei Spalten an einem Flybar 1 m, mit zwei Half Couplern am vorderen unteren Gurt. Höhen der Module von oben nach unten */
  const strip = (x: number, beam: number, z: number, heights: number[], value: number, play: Item["play"]) => {
    const only = { option: { choice: "led", value } }; let at = beam - CHORD - 40.5;
    for (const k of both) put("halbschelle_m12", [x + k * 250, beam - CHORD, z + CHORD], only);
    put("dmt_premiere_flybar_1000", [x, at - 80, z + CHORD], only); at -= 160;
    for (const h of heights) { for (const k of both) put(`dmt_premiere_ps39_500x${h}`, [x + k * 250, at - h / 2, z + CHORD], { ...only, play }); at -= h; }
  };
  const main = { show: "strahlen", dim: 60 } as const;
  for (const x of [-2500, -1500, -500, 500, 1500, 2500]) strip(x, g.y, g.z, [1000, 1000, 1000], 0, main);
  for (const s of both) strip(s * 4700, LOW, -Z, [1000, 1000, 1000, 500], 0, { show: "verlauf", dim: 50 });
  for (const x of [-1500, -500, 500, 1500]) strip(x, g.y, g.z, [1000, 1000, 500], 1, main);
  // Flammen mit Abstand vor den Bässen und der vorderen Dachtraverse, CO2 auf der Vorderkante, Nebel von hinten
  for (const s of both) {
    for (const x of [2000, 4800]) put("flamme", [s * x, 0, D + 2800]);
    for (const x of [1400, 4300]) put("co2", [s * x, deck, D - 300]);
    put("nebel", [s * 3500, deck, -D + 600], { rot: turn([0, 1, 0], -s * 0.6) });
    // Laser hinten auf der Bühne, alle Strahlen steigen über das Publikum: außen grüne Fächer, neben der Wand blaue Wellen
    put("laser", [s * 4600, deck, -D + 500], { rot: turn([0, 1, 0], -s * 0.22), laser: { show: "faecher", wide: 46, high: 8, rays: 10, tilt: 17 } });
    put("laser", [s * 1600, deck, -D + 500], { rot: turn([0, 1, 0], s * 0.1), color: "#1f7bff", laser: { show: "welle", wide: 40, high: 8, tilt: 15, dim: 55 } });
  }
}
export const CHOICE = { id: "led", name: "LED-Wand", options: ["6 × 3 m, dazu zwei Bahnen 1 × 3,5 m", "4 × 2,5 m", "Keine"], active: 0 };
export const NOTES = [
  "Planungsvorlage. Sie ersetzt keinen Standsicherheitsnachweis: Dach, Ballast, Wind, Lasten und das Tor der LED-Wand sind hier nicht geprüft.",
  "Die LED-Wand hängt an einem eigenen Tor mit 6,5 m lichter Weite. Über die 12 m der hinteren Dachtraverse wäre sie nach der Tabelle des Traversenherstellers zu schwer. Das Tor muss gegen Kippen gesichert werden, das ist nicht gezeichnet.",
  "Angenommen: Bühnenhöhe 1 m, Größe und Aufbau des Dachs, Dachträger, Zahl und Lage der Lampen, PA-Türme, Länge und Winkel der Arrays, Zahl und Lage der Bässe, Aufhängung der Flybars mit Half Couplern, Flammenwerfer, CO₂-Jets, Nebelkanonen und Laser samt Maßen. Offen ist, wie viele LED-Module untereinander hängen dürfen.",
  "Die Arrays hängen an zwei eigenen Türmen aus Traversen, 8,5 m hoch. Ihre Standsicherheit, der Ballast und der Wind sind nicht nachgewiesen. Löcher, Winkel und Lasten der KSL-Arrays mit d&b ArrayCalc prüfen. Ohne Sicherungskette gezeichnet.",
  "Flammen, CO₂, Nebel und Laser sind nur für das Bild da. Sicherheitsabstände, Brandschutz, Gaskonzentration, Lasersicherheit und Genehmigungen prüft Vision nicht.",
  "Füße nach der Nivtec-Regel 4-2-2-1. Ab 80 cm Bühnenhöhe gehören Diagonalen unter die Podeste. Sie sind nicht gezeichnet.",
];

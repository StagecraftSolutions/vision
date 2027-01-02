// Band, Publikum und Gelände der Bühnenvorlagen. Beides lässt sich im Plan abschalten (`choices`). Beschreibung: docs/umgebung.md
import { Quaternion, Vector3 } from "three";
import type { Item, Vec3 } from "./plan.ts";
import type { kit } from "./stage.ts";

type Kit = ReturnType<typeof kit>;
export const BAND = { id: "band", name: "Band und Backline", options: ["Auf der Bühne", "Keine"], active: 0 };
export const CROWD = { id: "publikum", name: "Publikum und Gelände", options: ["Zeigen", "Keine"], active: 0 };
const UP: Vec3 = [0, 1, 0], HALF = Math.PI / 2;

/** Band mit Schlagzeug hinten in der Mitte. `y` Oberkante der Bühne, `back` Mitte des Schlagzeugs, `front` Linie der Musiker, `wide` Abstand zur Mitte */
export function band({ put, chain, turn, round, items }: Kit, { y, back, front, wide }: { y: number; back: number; front: number; wide: number }): void {
  const on: Partial<Item> = { option: { choice: BAND.id, value: 0 } };
  /** Galgenstativ mit Mikrofon. `to`: Richtung des Galgens um die Hochachse, 0 zeigt nach rechts. Mikrofon bei 90° in Richtung des Galgens, bei 0° quer nach unten */
  const mic = (id: string, x: number, z: number, to: number, joints: Record<string, number>, tilt = 90) => { put("km_210_9", [x, y, z], { ...on, rot: turn(UP, to), joints }); chain([id], on, { [id]: { neigung: tilt } });
    // Im Gewinde ist das Mikrofon frei drehbar: quer zum Galgen soll es nach unten zeigen, nicht nach oben
    const m = items.at(-1)!, q = new Quaternion(...m.rot); if (tilt < 90 && new Vector3(1, 0, 0).applyQuaternion(q).y > 0.01) m.rot = round(q.multiply(new Quaternion(0, 1, 0, 0)));
  };
  put("schlagzeugteppich_200x200", [0, y, back], on); put("schlagzeug_5teilig", [0, y + 7, back], on); put("mensch_schlagzeug", [0, y + 7, back - 400], on);
  mic("mikrofon_bassdrum", -70, back + 1200, HALF, { neigung: -52, ausleger: 310 });
  for (const s of [-1, 1]) mic("mikrofon_kleinmembran", s * 1150, back, s < 0 ? 0 : Math.PI, { hoehe: 705, neigung: 40, ausleger: 310 }, -40);
  // Verstärker hinter den Musikern, vor der Gitarrenbox ein Mikrofon
  put("gitarrenbox_4x12", [-wide, y, back - 250], on); chain(["gitarren_topteil"], on); mic("mikrofon_instrument", -wide + 150, back + 440, HALF, { neigung: -35 });
  put("bassbox_8x10", [wide, y, back - 250], on); chain(["bass_topteil"], on);
  put("gitarrenstaender", [-wide - 750, y, back - 150], { ...on, rot: turn(UP, 0.3) }); chain(["akustikgitarre"], on);
  put("mensch_gesang", [0, y, front + 500], on);
  for (const [s, who, high] of [[-1, "mensch_gitarre", 570], [1, "mensch_bass", 500]] as const) { put(who, [s * wide, y, front], { ...on, rot: turn(UP, -s * 0.12) }); mic("mikrofon_gesang", s * wide, front + 680, HALF, { hoehe: high, neigung: 14 }); }
}

/** Reihenmaß der Publikumsblöcke: Breite, Tiefe mit 50 und mit 100 Personen */
const TILE = { w: 6900, near: 3450, deep: 4950 }, GAP = 300;
/** Absperrung vor der Bühne: `n` Elemente von je 1 m, die Front liegt bei `z`. Dahinter Publikum in `cols` Spalten (gerade Zahl) und `rows` Reihen zu je 100 Personen.
 *  In den beiden mittleren Spalten steht vorn ein Block mit 50 genauer gezeichneten. `free`: [Spalte, Reihe] bleibt leer. Ergebnis: Mitte eines Feldes */
export function crowd({ put, turn }: Kit, z: number, n: number, cols: number, rows: number, free: [number, number][] = []): (col: number, row: number) => Vec3 {
  const on: Partial<Item> = { option: { choice: CROWD.id, value: 0 } }, back = turn(UP, Math.PI), from = z + GAP, inner = (c: number) => c === cols / 2 || c === cols / 2 - 1;
  const at = (c: number, r: number): Vec3 => [(c - (cols - 1) / 2) * TILE.w, 0, from + (inner(c) ? (r ? TILE.near + (r - 0.5) * TILE.deep : TILE.near / 2) : (r + 0.5) * TILE.deep)];
  for (let i = 0; i < n; i++) put("buehnenabsperrung_100", [(i - (n - 1) / 2) * 1000, 0, z], on);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (!free.some(([x, y]) => x === c && y === r)) put(inner(c) && !r ? "publikum_50" : "publikum_100", at(c, r), { ...on, rot: back });
  return at;
}
/** Bühne L: 1.500 Personen auf rund 28 × 20 m, neben der Bühne ein Seecontainer */
export function crowdL(k: Kit): void {
  crowd(k, 5300, 14, 4, 4); k.put("seecontainer_20", [-9800, 0, -1200], { option: { choice: CROWD.id, value: 0 }, rot: k.turn(UP, -HALF) });
}
/** Mitte der beiden Felder, in denen die Delay-Tower der Festivalbühne stehen (src/core/delay.ts) */
export const DELAY_AT = { x: 1.5 * TILE.w, z: 8300 + GAP + 3.5 * TILE.deep };
/** Festivalbühne: 5.000 Personen auf rund 55 × 35 m, frei bleiben die Delay-Tower, das FOH und die hinteren Ecken. Rundherum Zelte, Container, Kabelbrücken und Bäume */
export function crowdF(k: Kit): void {
  const { put, chain, turn } = k, on: Partial<Item> = { option: { choice: CROWD.id, value: 0 } };
  const [x, , z] = crowd(k, 8300, 28, 8, 7, [[2, 3], [5, 3], [3, 4], [0, 6], [7, 6]])(3, 4);
  put("toolport_quicktent_4x4", [x, 0, z], on); put("mensch_technik", [x - 700, 0, z - 700], { ...on, rot: turn(UP, Math.PI + 0.1) }); put("mensch_mann", [x + 500, 0, z - 500], { ...on, rot: turn(UP, Math.PI - 0.3) });
  put("toolport_quicktent_3x3", [-14000, 0, -3000], on); put("gruppe_gespraech_5", [-14000, 0, 1200], on);
  // Zwei Container gestapelt, einer daneben, die Türen nach vorn
  for (const y of [0, 2591]) put("seecontainer_20", [14500, y, -4000], { ...on, rot: turn(UP, -HALF) }); put("seecontainer_10", [17600, 0, -2466], { ...on, rot: turn(UP, -HALF) });
  // Kabel zur Bühne laufen entlang x, quer dazu geht das Publikum
  put("kabelbruecke_5", [-18000, 0, 5200], { ...on, rot: turn(UP, -HALF) }); chain(["kabelbruecke_5", "kabelbruecke_5"], on);
  for (const [id, a, b] of [["laubbaum_16", -22000, -12000], ["fichte_16", -10000, -16500], ["birke_12", 2500, -15000], ["laubbaum_10", 12500, -15000], ["fichte_8", 22500, -9500], ["laubbaum_6", 25000, 1500], ["laubbaum_10", -26000, 1000]] as const) put(id, [a, 0, b], { ...on, rot: turn(UP, (a * 7) % 6) });
}

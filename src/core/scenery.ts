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

/** Absperrung vor der Bühne: `n` Elemente von je 1 m, die Front liegt bei `z`. Dahinter Publikum in Blöcken, Mitte und Zahl der Köpfe je Block */
export function crowd({ put, turn }: Kit, z: number, n: number, blocks: [x: number, z: number, count: 10 | 25 | 50][]): void {
  const on: Partial<Item> = { option: { choice: CROWD.id, value: 0 } }, back = turn(UP, Math.PI);
  for (let i = 0; i < n; i++) put("buehnenabsperrung_100", [(i - (n - 1) / 2) * 1000, 0, z], on);
  for (const [x, at, count] of blocks) put(`publikum_${count}`, [x, 0, at], { ...on, rot: back });
}

/** Rund um die Festivalbühne: FOH-Zelt hinter dem Publikum, seitlich, damit der Blick auf die Bühne frei bleibt, Zelt neben der Bühne, Kabelbrücken im Laufweg, Bäume */
export function grounds({ put, chain, turn }: Kit): void {
  const on: Partial<Item> = { option: { choice: CROWD.id, value: 0 } };
  put("toolport_quicktent_4x4", [-7000, 0, 17000], on); put("mensch_technik", [-7700, 0, 16300], { ...on, rot: turn(UP, Math.PI + 0.1) }); put("mensch_mann", [-6500, 0, 16500], { ...on, rot: turn(UP, Math.PI - 0.3) });
  put("toolport_quicktent_3x3", [-11000, 0, -3000], on); put("gruppe_gespraech_5", [-11000, 0, 1200], on);
  // Kabel zum FOH laufen entlang z, quer dazu geht das Publikum
  put("kabelbruecke_5", [-7000, 0, 12700], { ...on, rot: turn(UP, -HALF) }); chain(["kabelbruecke_5", "kabelbruecke_5"], on);
  for (const [id, x, z] of [["laubbaum_16", -15500, -11500], ["fichte_16", -7500, -14500], ["birke_12", 2500, -14000], ["laubbaum_10", 9500, -12500], ["fichte_8", 14500, -8500], ["laubbaum_6", 15800, 1500], ["laubbaum_10", -15800, 9000]] as const) put(id, [x, 0, z], { ...on, rot: turn(UP, (x * 7) % 6) });
}

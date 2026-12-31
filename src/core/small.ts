// Kleine Beispiele: je ein Aufbau, der ein Stück der Verbindungen und Lasten zeigt. Aufruf über scripts/vorlagen.mjs
import type { Article } from "./parts.ts";
import { controls, setValue } from "./joints.ts";
import type { Item, Plan, Vec3 } from "./plan.ts";
import { attach, mates } from "./snap.ts";
import { link } from "./axes.ts";
import { kit } from "./stage.ts";

export type Small = "distanzstange" | "gabellift";
const DECK = 600, NAME: Record<Small, string> = { distanzstange: "Beispiel: Boxen auf Distanzstangen", gabellift: "Beispiel: Traverse auf zwei Gabelliften" };
const PROOF = "Planungsbeispiel. Es ersetzt keinen Standsicherheitsnachweis: Lasten, Kippen, Ballast und Wind sind hier nicht geprüft.";

export function small(which: Small, articles: Article[]): Plan {
  const { parts, items, part, put, chain } = kit(which[0], articles), X = 2000, Z = 1500;
  for (let z = -Z + 500; z < Z; z += 1000) for (let x = -X + 1000; x < X; x += 2000) put("nivtec_podest_200x100", [x, DECK, z]);
  const notes = [PROOF];
  if (which === "distanzstange") {
    // Bass, Distanzstange fast ganz ausgefahren, Hülse 35 mm mit Schraube M10, Schwenkbügel, X206 leicht nach unten geneigt und etwas zur Mitte gedreht
    for (const s of [-1, 1]) {
      put("dbtechnologies_vio_s118r", [s * (X + 700), 0, Z - 100]);
      const pole = controls(part("km_21337"))[0], turn = -s * 8;
      chain(["km_21337", "gravity_sf36m10m", "dbtechnologies_vb_2x6_buegel", "dbtechnologies_vio_x206"], {}, { km_21337: setValue(pole, {}, 500), dbtechnologies_vb_2x6_buegel: { schwenken: turn, neigung: 8 } });
    }
    notes.push("Angenommen: Bühnenhöhe 60 cm, Distanzstange auf 1,41 m ausgefahren, Lautsprecher 8° nach unten und 8° zur Mitte.");
  } else {
    const lift = part("vmb_tl_a300"), height = setValue(controls(lift)[0], {}, 2400), lifts: Item[] = [];
    for (const s of [-1, 1]) { put(lift, [s * 1900, 0, -Z - 1150], { joints: height }); lifts.push(items.at(-1)!); }
    // Zwei Traversen zu 3 m, mittig gestoßen, liegen auf den Gabeln
    const truss = part("hofkon_290_4_3000"), at = attach({ id: "neu", part: truss.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] }, lifts[0], [lifts[0]], parts)!.pos;
    for (const s of [-1, 1]) put(truss, [s * 1500, at[1], at[2]], { finish: "schwarz" });
    const low = at[1] - 120, look = (x: number): Partial<Item> => ({ color: "#ff8a3d", aim: [x * 0.7, DECK, 0] as Vec3, light: { dim: 80, zoom: 30 } });
    for (const x of [-2600, -900, 900, 2600]) put("wash", [x, low, at[2] + 120], look(x));
    for (const x of [-450, 450]) put("spot", [x, low, at[2] + 120], { color: "#ffffff", aim: [x * 0.5, DECK, 300], light: { dim: 60, zoom: 18 } });
    for (const m of mates(items, parts)) if (["truss-hofkon-290-4", "tube-50"].includes(m.system)) link(items, m, true);
    notes.push("Angenommen: Bühnenhöhe 60 cm, Gabelhöhe 3,40 m, Lampen und ihre Zahl.");
  }
  return { format: "stagecraft-vision", version: 1, id: `vorlage-${which}`, name: NAME[which], updated: "2026-12-31T00:00:00.000Z", room: { width: 10000, depth: 9000, height: 6000 }, items, parts, notes };
}

// Beispielplan für den ersten Besuch: kleine Bühne mit Traversenbogen und Lampen.
import { Quaternion, Vector3 } from "three";
import { emptyPlan, newId, type Part, type Plan, type Vec3 } from "./plan.ts";
import { EXAMPLES, fromArticle } from "./parts.ts";

/** Stand eines Library-Artikels, damit das Beispiel auch ohne Verbindung vollständig ist */
const DECK = fromArticle({
  id: "nivtec_podest_200x100", name: "Nivtec Podest 200 × 100 cm", category: "buehne/podeste", kind: "stage_deck", weightKg: 33,
  dimensions: { w: 2000, h: 90, d: 1000 }, mount: { provides: [{ system: "frame-nivtec" }] }, specs: { legInset: 75 }, media: { model: { file: "nivtec_podest_200x100.glb" } },
})!;

export function examplePlan(): Plan {
  const p = emptyPlan("Beispiel: Bühne 6 × 4 m"), part = (id: string) => EXAMPLES.find((x) => x.id === `beispiel_${id}`)!;
  const add = (t: Part, pos: Vec3, turn?: [Vec3, number]) => {
    p.parts[t.id] = structuredClone(t);
    p.items.push({ id: newId(), part: t.id, pos, rot: turn ? (new Quaternion().setFromAxisAngle(new Vector3(...turn[0]), turn[1]).toArray().map((x) => Math.round(x * 1e6) / 1e6) as [number, number, number, number]) : [0, 0, 0, 1] });
  };
  for (const x of [-2000, 0, 2000]) for (const z of [-1500, -500, 500, 1500]) add(DECK, [x, 800, z]);
  const X = 3355, Z = -1000, top = 10 + 3000 + 355;
  for (const s of [-1, 1]) {
    add(part("bodenplatte"), [s * X, 0, Z]);
    add(part("traverse_3000"), [s * X, 1510, Z], [[0, 0, 1], Math.PI / 2]);
    add(part("ecke_2"), [s * X, top, Z], s > 0 ? [[0, 1, 0], Math.PI] : undefined);
    add(part("traverse_3000"), [s * 1500, top, Z]);
  }
  for (const x of [-2200, -750, 750, 2200]) add(part("lampe"), [x, top - 120, Z + 120]);
  return p;
}

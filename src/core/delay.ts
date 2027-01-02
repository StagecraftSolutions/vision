// Delay-Tower aus Layher-Gerüst: Turm mit breitem Fuß, Ballast und Ausleger, daran ein Line-Array am Kettenzug. Aufruf über scripts/vorlagen.mjs
import { Quaternion, Vector3 } from "three";
import { hitchOf } from "./joints.ts";
import { LOOK } from "./light.ts";
import { flown } from "./pa.ts";
import type { Article } from "./parts.ts";
import type { Group } from "./groups.ts";
import type { Item, Plan, Quat, Vec3 } from "./plan.ts";
import { addScaffold, armAt, PRESETS, type Scaffold } from "./scaffold.ts";
import { kit } from "./stage.ts";

type Kit = ReturnType<typeof kit>;
export const DELAY: Scaffold = PRESETS.find((p) => p.key === "delay")!.make();
/** KSL8 von oben nach unten, für die Fläche hinter dem Turm */
const PINS = [0, 0, 1, 2, 3], CHORD = 500;
/** Setzt einen Turm mit Array. `at`: Mitte am Boden, `yaw`: Drehung um die Hochachse in Grad. Ergebnis: seine Gruppen */
export function delayTower(k: Kit, at: Vec3, yaw: number, id: string, name: string, more: Partial<Item> = {}): Record<string, Group> {
  const { items, parts, part, put } = k, from = items.length, groups: Record<string, Group> = { [id]: { name } }, frame = `${id}-geruest`;
  // Erst gerade in der Mitte bauen, dann als Ganzes drehen und hinstellen
  const box = { items: [] as Item[], parts, groups: {} } as unknown as Plan; let n = 0; addScaffold(box, DELAY, [0, 0, 0], [0, 0, 0, 1], "Gerüst", part, () => `n${++n}`, frame);
  for (const i of box.items) put(i.part, i.pos, { rot: i.rot, group: frame, ...more }); groups[frame] = { ...box.groups![frame], in: id };
  const sling = "safetex_sx_steel_020_1m", pin = "greenpin_g4161_2000", motor = "chainmaster_d8plus_1000_18", [x, y, z] = armAt(DELAY)!, own = { ...more, group: id };
  // Steelflex um den Untergurt des vorderen Gitterträgers, Schäkel, Kettenzug, Flugrahmen
  const hitch = hitchOf(part(sling), { hitch: "umgelegt" })!, clamp = hitch.clamps[0].origin, load = hitch.docks.find((d) => d.axis[1] < 0)!.origin, tube = y - CHORD, seat: Vec3 = [x - clamp[0], tube - clamp[1], z - clamp[2]];
  put(sling, seat, { ...own, hitch: "umgelegt" }); const eye = seat[1] + load[1]; put(pin, [seat[0] + load[0], eye, seat[2] + load[2]], own);
  const hook = eye + part(pin).docks.find((d) => d.id === "bolzen")!.origin[1], low = part(motor).docks.find((d) => d.id === "oese")!.origin;
  put(motor, [x, hook, z], own); flown(k, { frame: "dbaudio_z5721", element: "dbaudio_ksl8", pins: PINS, eye: [x + low[0], hook + low[1], z + low[2]], tilt: 3 }, own);
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (yaw * Math.PI) / 180); for (const i of items.slice(from)) { i.pos = new Vector3(...i.pos).applyQuaternion(q).add(new Vector3(...at)).toArray().map((v) => Math.round(v * 100) / 100 + 0) as Vec3; i.rot = q.clone().multiply(new Quaternion(...i.rot)).normalize().toArray().map((v) => Math.round(v * 1e6) / 1e6 + 0) as Quat; }
  return groups;
}
export const DELAY_NOTES = [
  "Delay-Tower: Planungsbeispiel, kein Standsicherheitsnachweis. Höhe, Ballast (4 Körper, zusammen 5.000 kg), Ausleger, Aussteifung und Wind sind angenommen. Für den PA-Turm PLUS gibt es bei Layher ein Prüfbuch, danach oder nach eigener Statik bauen.",
  "Angenommen am Delay-Tower: Steelflex um den Untergurt des vorderen Gitterträgers, 6 KSL8, Winkel und Höhe. Löcher, Winkel und Lasten mit d&b ArrayCalc prüfen, die Laufzeit misst das Systemteam vor Ort. Abhebesicherungen, Splinte und Anker sind nicht gezeichnet.",
];
/** Zwei Türme im Publikum der Festivalbühne, leicht zur Mitte gedreht. Wegschaltbar über „Delay-Tower“ */
export function withDelay(p: Plan, articles: Article[]): Plan {
  const k = kit("delay", articles), groups = { ...p.groups }; for (const [key, name, x, yaw] of [["l", "links", -8500, 8], ["r", "rechts", 8500, -8]] as const) Object.assign(groups, delayTower(k, [x, 0, 22000], yaw, `delay-${key}`, `Delay-Tower ${name}`, { option: { choice: "delay", value: 0 } }));
  return { ...p, room: { ...p.room, width: Math.max(p.room.width, 28000), depth: Math.max(p.room.depth, 56000) }, items: [...p.items, ...k.items], parts: { ...p.parts, ...k.parts }, groups, choices: [...(p.choices ?? []), { id: "delay", name: "Delay-Tower", options: ["Zwei Tower aus Layher-Gerüst", "Keine"], active: 0 }], notes: [...(p.notes ?? []), ...DELAY_NOTES] };
}
/** Regieplatz mit zwei Ebenen, Beispiel auf der Startseite */
export function fohExample(articles: Article[]): Plan {
  const k = kit("t", articles), p: Plan = { format: "stagecraft-vision", version: 1, id: "vorlage-foh", name: "Beispiel: Regieplatz aus Layher-Gerüst", updated: "2026-12-31T00:00:00.000Z", room: { width: 12000, depth: 12000, height: 8000 }, items: k.items, parts: k.parts, look: { ...LOOK }, notes: ["Planungsbeispiel, kein Standsicherheitsnachweis. Aussteifung, Verankerung, Ballast, Dach und Wind muss eine Fachperson festlegen."] };
  let n = 0; addScaffold(p, PRESETS.find((x) => x.key === "foh")!.make(), [0, 0, 0], [0, 0, 0, 1], "Regieplatz", k.part, () => `t-${++n}`, "foh"); return p;
}
export function delayExample(articles: Article[]): Plan {
  const k = kit("t", articles), groups = delayTower(k, [0, 0, 0], 0, "delay", "Delay-Tower");
  return { format: "stagecraft-vision", version: 1, id: "vorlage-delay", name: "Beispiel: Delay-Tower aus Layher-Gerüst", updated: "2026-12-31T00:00:00.000Z", room: { width: 12000, depth: 12000, height: 11000 }, items: k.items, parts: k.parts, groups, look: { ...LOOK }, notes: DELAY_NOTES };
}

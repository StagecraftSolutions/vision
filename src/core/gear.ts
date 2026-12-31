// Lampen, Lautsprecher und Kleinteile, die es in der Library noch nicht gibt. Eigene, vereinfachte Formen nach Maß.
import type { Dock, Layer, Part, Shape, Vec3 } from "./plan.ts";

/** Mitte Rohr bis Oberkante Gerät: Klammer und Bügel */
export const HOOK = 60;
const TUBE = "tube-50", MADE = "Maße nach Hersteller, Form vereinfacht", GUESS = "Maße angenommen";
const hung = (w: number, h: number, d: number) => ({ size: [w, h, d] as Vec3, box: { min: [-w / 2, -HOOK - h, -d / 2] as Vec3, max: [w / 2, 35, d / 2] as Vec3 }, clamp: TUBE });
const make = (id: string, name: string, layer: Layer, shape: Shape, info: string, rest: Partial<Part> & { size: Vec3 }): Part =>
  ({ id: `form_${id}`, name, layer, docks: [], rails: [], model: { shape }, origin: "center", source: "beispiel", info, ...rest });

const VIO: [string, Vec3] = ["rig-vio-l208", [600, 260, 390]];
const rig = (id: string, y: number, up: number): Dock => ({ id, system: VIO[0], origin: [0, y, 0], axis: [0, up, 0], up: [0, 0, 1], turns: 1 });
/** Abstand Rohrmitte bis Unterkante Flugrahmen, mit Anschlagmittel */
export const DROP = 743;

export const GEAR: Part[] = [
  make("azor_s2", "Cameo Azor S2", "licht", "movinghead", MADE, { ...hung(372, 601, 238), weightKg: 19.7, beam: 14 }),
  make("mac_aura", "Martin MAC Aura", "licht", "movinghead", GUESS, { ...hung(302, 360, 302), beam: 26 }),
  make("wash", "LED-Washer, Modell offen", "licht", "movinghead", GUESS, { ...hung(330, 400, 260), beam: 32 }),
  make("spot", "LED-Spot, Modell offen", "licht", "movinghead", GUESS, { ...hung(370, 580, 240), beam: 12 }),
  make("blinder", "Blinder 4-fach, Modell offen", "licht", "blinder", GUESS, { ...hung(420, 420, 180), beam: 60 }),
  make("arri_l7c", "ARRI L7-C", "licht", "lamp", MADE, { ...hung(351, 571, 374), weightKg: 8.2, beam: 34 }),
  make("vio_l208", "dBTechnologies VIO L208", "ton", "speaker", MADE, { size: VIO[1], weightKg: 18.1, docks: [rig("oben", 130, 1), rig("unten", -130, -1)] }),
  make("vio_flug", "Flugrahmen für VIO L208, vereinfacht", "ton", "flybar", GUESS, { size: [600, 60, 390], clamp: TUBE, box: { min: [-300, -DROP, -195], max: [300, 35, 195] }, docks: [rig("unten", -DROP, -1)] }),
  make("vio_x206", "dBTechnologies VIO X206", "ton", "speaker", MADE, { size: [210, 650, 270], weightKg: 17.3, box: { min: [-105, -HOOK - 650, -135], max: [105, 35, 135] }, clamp: TUBE }),
  make("vio_s118", "dBTechnologies VIO S118", "ton", "sub", MADE, { size: [720, 520, 695], weightKg: 45.1, origin: "bottom" }),
  make("klett", "Klettband-Aufnahme für Skirting", "buehne", "holder", GUESS, { size: [60, 70, 20], box: { min: [-30, -80, 0], max: [30, -10, 20] } }),
];

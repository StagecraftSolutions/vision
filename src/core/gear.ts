// Lampen, Lautsprecher und Kleinteile, die es in der Library noch nicht gibt. Eigene, vereinfachte Formen nach Maß.
import type { Layer, Part, Shape, Vec3 } from "./plan.ts";

/** Mitte Rohr bis Oberkante Gerät: Klammer und Bügel */
export const HOOK = 60;
const TUBE = "tube-50", MADE = "Maße nach Hersteller, Form vereinfacht", GUESS = "Maße angenommen";
const hung = (w: number, h: number, d: number) => ({ size: [w, h, d] as Vec3, box: { min: [-w / 2, -HOOK - h, -d / 2] as Vec3, max: [w / 2, 35, d / 2] as Vec3 }, clamp: TUBE });
const make = (id: string, name: string, layer: Layer, shape: Shape, info: string, rest: Partial<Part> & { size: Vec3 }): Part =>
  ({ id: `form_${id}`, name, layer, docks: [], rails: [], model: { shape }, origin: "center", source: "beispiel", info, ...rest });

/** Länge des Anschlagmittels: Mitte Traversenrohr bis Loch im Flugrahmen */
export const SLING = 680;

export const GEAR: Part[] = [
  make("azor_s2", "Cameo Azor S2", "licht", "movinghead", MADE, { ...hung(372, 601, 238), weightKg: 19.7, beam: 14 }),
  make("mac_aura", "Martin MAC Aura", "licht", "movinghead", GUESS, { ...hung(302, 360, 302), beam: 26 }),
  make("wash", "LED-Washer, Modell offen", "licht", "movinghead", GUESS, { ...hung(330, 400, 260), beam: 32 }),
  make("spot", "LED-Spot, Modell offen", "licht", "movinghead", GUESS, { ...hung(370, 580, 240), beam: 12 }),
  make("blinder", "Blinder 4-fach, Modell offen", "licht", "blinder", GUESS, { ...hung(420, 420, 180), beam: 60 }),
  make("arri_l7c", "ARRI L7-C", "licht", "lamp", MADE, { ...hung(351, 571, 374), weightKg: 8.2, beam: 34 }),
  make("anschlag", "Anschlagmittel für Flugrahmen, vereinfacht", "ton", "sling", GUESS, { size: [60, SLING, 60], clamp: TUBE, box: { min: [-30, -SLING - 10, -30], max: [30, 35, 30] }, docks: [{ id: "unten", system: "hang", origin: [0, -SLING, 0], axis: [0, -1, 0], up: [0, 0, 1], turns: 24 }] }),
  make("klett", "Klettband-Aufnahme für Skirting", "buehne", "holder", GUESS, { size: [60, 70, 20], box: { min: [-30, -80, 0], max: [30, -10, 20] } }),
];

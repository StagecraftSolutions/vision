// Lampen, Lautsprecher und Kleinteile, die es in der Library noch nicht gibt. Eigene, vereinfachte Formen nach Maß.
import type { Dock, Layer, Part, Shape, Vec3 } from "./plan.ts";

/** Mitte Rohr bis Oberkante Gerät: Klammer und Bügel */
export const HOOK = 60;
const TUBE = "tube-50", MADE = "Maße nach Hersteller, Form vereinfacht", GUESS = "Maße angenommen";
const hung = (w: number, h: number, d: number) => ({ size: [w, h, d] as Vec3, box: { min: [-w / 2, -HOOK - h, -d / 2] as Vec3, max: [w / 2, 35, d / 2] as Vec3 }, clamp: TUBE });
const make = (id: string, name: string, layer: Layer, shape: Shape, info: string, rest: Partial<Part> & { size: Vec3 }): Part =>
  ({ id: `form_${id}`, name, layer, docks: [], rails: [], model: { shape }, origin: "center", source: "beispiel", info, ...rest });

/** Schäkel zwischen Schlinge und Flugrahmen: Auflage der Schlinge bis Bolzen */
export const SHACKLE = 50;
const hang = (id: string, y: number, up: number): Dock => ({ id, system: "hang", origin: [0, y, 0], axis: [0, up, 0], up: [0, 0, 1], turns: 24 });

export const GEAR: Part[] = [
  make("wash", "LED-Washer, Modell offen", "licht", "movinghead", GUESS, { ...hung(330, 400, 260), beam: 32 }),
  make("spot", "LED-Spot, Modell offen", "licht", "movinghead", GUESS, { ...hung(370, 580, 240), beam: 12 }),
  make("blinder", "Blinder 4-fach, Modell offen", "licht", "blinder", GUESS, { ...hung(420, 420, 180), beam: 60 }),
  make("arri_l7c", "ARRI L7-C", "licht", "lamp", MADE, { ...hung(351, 571, 374), weightKg: 8.2, beam: 34 }),
  make("schaekel", "Schäkel, Größe angenommen", "ton", "shackle", GUESS, { size: [90, SHACKLE + 26, 20], box: { min: [-45, -SHACKLE - 12, -10], max: [45, 14, 10] }, docks: [hang("oben", 0, 1), hang("unten", -SHACKLE, -1)] }),
  make("klett", "Klettband-Aufnahme für Skirting", "buehne", "holder", GUESS, { size: [60, 70, 20], box: { min: [-30, -80, 0], max: [30, -10, 20] } }),
  // Maße üblicher Geräte, keinem Modell nachgebaut
  make("flamme", "Flammenwerfer, Modell offen", "effekte", "flame", GUESS, { size: [330, 300, 330], origin: "bottom", weightKg: 14, effect: { kind: "flamme", origin: [0, 300, 0], axis: [0, 1, 0] } }),
  make("co2", "CO₂-Jet, stehend, Modell offen", "effekte", "jet", GUESS, { size: [220, 330, 220], origin: "bottom", weightKg: 5, effect: { kind: "co2", origin: [0, 330, 0], axis: [0, 1, 0] } }),
  make("co2_hang", "CO₂-Jet, hängend, Modell offen", "effekte", "jet", GUESS, { ...hung(220, 330, 220), weightKg: 5.5, effect: { kind: "co2", origin: [0, -HOOK - 330, 0], axis: [0, -1, 0] } }),
  make("nebel", "Nebelkanone, Modell offen", "effekte", "fogger", GUESS, { size: [340, 300, 620], origin: "bottom", weightKg: 17, effect: { kind: "nebel", origin: [0, 175, 318], axis: [0, 0.17, 0.985] } }),
  make("laser", "Showlaser, stehend, Modell offen", "effekte", "laser", GUESS, { size: [300, 260, 340], origin: "bottom", weightKg: 15, laser: { pivot: [0, 150, 0], out: 172, angle: 60 } }),
  make("laser_hang", "Showlaser, hängend, Modell offen", "effekte", "laser", GUESS, { ...hung(300, 260, 340), weightKg: 15, laser: { pivot: [0, -HOOK - 150, 0], out: 172, angle: 60 } }),
];

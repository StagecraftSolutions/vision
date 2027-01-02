// Startseite: was sich einzeln planen lässt, und die Beispiele dazu. Die Beispiele entstehen aus den mitgelieferten Vorlagen. Ohne Browser nutzbar.
import { component, EAR, FRONT, HE, socket, type Cutout } from "./make.ts";
import { emptyPlan, newId, type Item, type Part, type Plan } from "./plan.ts";
import { examplePlan } from "./example.ts";
import type { Connectors, Text } from "./panel.ts";

export interface Sample { key: string; title: string }
/** Ein Bereich der Startseite. `key` ist auch die Adresse: ?start=rack beginnt neu, ?start=rack-side öffnet das Beispiel */
export interface Start { key: string; title: string; text: string; fresh: string; samples: Sample[]; /** Was hier noch Vorschau oder geplant ist */ next?: { tag: "Vorschau" | "geplant"; text: string } }
export const STARTS: Start[] = [
  { key: "rack", title: "Rack", text: "Gehäuse wählen, Geräte nach Höheneinheiten einbauen, verkabeln. Stückliste und Bauanleitung entstehen dabei.", fresh: "Neues Rack", samples: [
    { key: "rack-side", title: "Side-Rack mit Stagebox" }, { key: "rack-endstufen", title: "Endstufen-Rack" }, { key: "rack-funk", title: "Funk-Rack" }, { key: "rack-lichtnetz", title: "Lichtnetz-Rack" }] },
  { key: "line-array", title: "Line-Array", text: "Zahl der Elemente, Lochpositionen und Winkel einstellen. Daneben steht, wo der Schall im Publikum ankommt.", fresh: "Line-Array einstellen", next: { tag: "Vorschau", text: "Die Schallberechnung nutzt bisher nur Datenblattwerte. Geplant sind gemessene Lautsprecherdaten im Format GLL." }, samples: [
    { key: "line-array-6", title: "6 Elemente je Seite" }, { key: "line-array-4", title: "4 Elemente je Seite" }, { key: "line-array-ksl", title: "8 d&b KSL8 je Seite" }] },
  { key: "led-wand", title: "LED-Wand", text: "Wand aus Modulen mit 50 × 100 und 50 × 50 cm zusammenstellen. Dann das eigene Bild oder Video daraufziehen, auch eins über mehrere Wände.", fresh: "LED-Wand einstellen", samples: [
    { key: "led-wand-6x3", title: "6 × 3 m mit zwei Bahnen" }, { key: "led-wand-4x25", title: "4 × 2,5 m" }] },
  { key: "buehne", title: "Bühne aus Podesten", text: "Podeste legen, Geländer und Treppe ansetzen. Füße und Verbinder zählt Vision mit.", fresh: "Neue Bühne", samples: [
    { key: "buehne-ohne-gelaender", title: "6 × 4 m ohne Geländer" }, { key: "buehne-mit-gelaender", title: "6 × 4 m mit Geländer und Treppe" }] },
  { key: "traversen", title: "Traversenkonstrukt", text: "Traversen, Ecken und Stützen rasten aneinander ein. Lasten werden mit den Herstellerangaben verglichen.", fresh: "Neues Traversenkonstrukt", samples: [
    { key: "traversen-bogen", title: "Traversenbogen" }, { key: "traversen-dach", title: "Bühnendach 7 × 5 m" }] },
  { key: "geruest", title: "Gerüst", text: "Turm, Regieplatz oder Delay-Tower aus Layher Allround: Felder, Höhe, Beläge, Ballast und Ausleger einstellen. Vision setzt alle Teile und zählt sie.", fresh: "Neues Gerüst", samples: [
    { key: "beispiel_delay", title: "Delay-Tower mit Line-Array" }, { key: "geruest-foh", title: "Regieplatz mit zwei Ebenen" }] },
  { key: "rackblende", title: "Rackblende", text: "Stecker und Beschriftung auf der Blende anordnen, dann die Bohrschablone als PDF oder DXF ausgeben.", fresh: "Neue Rackblende", samples: [
    { key: "rackblende-signal", title: "Signalblende, 1 HE" }, { key: "rackblende-strom", title: "Stromblende, 2 HE" }] },
  { key: "venue", title: "Venue", text: "Saal, Foyer und Nebenräume nach Maß anlegen, mit 3D-Modell und Flugpunkten. Als Location steht das Haus in allen Projekten bereit.", fresh: "Neue Location", samples: [{ key: "venue-saal", title: "Saal mit Foyer" }] },
  { key: "design", title: "Ganzes Design", text: "Bühne, Traversen, Licht, Ton und Racks zusammen in einem Plan, mit beleuchteter Live-Ansicht. Lampen auch aus eigenen GDTF-Dateien, Austausch mit Lichtpulten über MVR.", fresh: "Neues Design", samples: [
    { key: "buehne_l", title: "Bühne L, 9 × 7 m" }, { key: "festival", title: "Festivalbühne, 12 × 10 m" }, { key: "beispiel_effekte", title: "Flammen, CO₂ und Nebel" }, { key: "beispiel_gabellift", title: "Traverse auf Gabelliften" }] },
];
/** Name in public/vorlagen/racks.json */
export const RACKS: Record<string, string> = { "rack-side": "Side-Rack mit Stagebox", "rack-endstufen": "Endstufen-Rack", "rack-funk": "Funk-Rack", "rack-lichtnetz": "Lichtnetz-Rack" };
/** Vorlage, aus der ein Beispiel entsteht */
export const BASE: Record<string, string> = { "line-array-6": "buehne_l", "line-array-4": "buehne_m", "line-array-ksl": "festival", "led-wand-6x3": "festival", "led-wand-4x25": "festival", "buehne-ohne-gelaender": "buehne_m", "buehne-mit-gelaender": "buehne_m", "traversen-dach": "buehne_m", "geruest-foh": "geruest_foh" };
export const known = (key: string) => STARTS.some((s) => s.key === key || s.samples.some((x) => x.key === key));

/** Auszug aus einem Plan: nur diese Teile, ohne Verweise auf den Rest */
function excerpt(from: Plan, name: string, keep: (p: Part, i: Item) => boolean): Plan {
  const items = from.items.filter((i) => keep(from.parts[i.part], i)).map((i) => structuredClone(i)), ids = new Set(items.map((i) => i.id)), used = new Set(items.map((i) => i.part));
  for (const i of items) { delete i.option; if (i.links) { i.links = i.links.filter((l) => ids.has(l.to)); if (!i.links.length) delete i.links; } }
  return { ...emptyPlan(name), updated: from.updated, room: { ...from.room }, items, parts: Object.fromEntries(Object.entries(from.parts).filter(([k]) => used.has(k)).map(([k, p]) => [k, structuredClone(p)])) };
}
const PROOF = "Planungsbeispiel. Es ersetzt keinen Standsicherheitsnachweis: Lasten, Kippen, Ballast und Wind sind hier nicht geprüft.";
const first = (i: Item) => !i.option || i.option.value === 0;
const SPEAKER = /^(dbtechnologies_(drk_208|vio_l208)|dbaudio_(ksl|z5721)|chainmaster_|safetex_|greenpin_)/, STAND = /^(km_|manfrotto_|globaltruss_472)/;

/** Beispiele, die aus einer Vorlage (`BASE`) oder ganz im Code entstehen */
export function sample(key: string, base?: Plan, cons?: Connectors | null): Plan {
  if (key.startsWith("line-array-")) return { ...excerpt(base!, `Beispiel: Line-Array mit ${key === "line-array-ksl" ? "8 KSL8" : `${key.slice(11)} Elementen`}`, (p, i) => first(i) && i.option?.choice !== "delay" && (SPEAKER.test(p.id) || p.id === "nivtec_podest_200x100" || (p.layer === "traversen" && !STAND.test(p.id)))), notes: [PROOF] };
  // Nur die Wand mit dem Tor, an dem sie hängt, und bei der großen dem hinteren Riegel für die Bahnen
  if (key.startsWith("led-wand-")) { const big = key === "led-wand-6x3"; return { ...excerpt(base!, `Beispiel: LED-Wand ${big ? "6 × 3" : "4 × 2,5"} m`, (p, i) => (i.option ? i.option.choice === "led" && i.option.value === (big ? 0 : 1) : p.id.startsWith("hofkon_") && i.pos[2] < -4590 && (big || i.pos[2] > -4610))), notes: [PROOF] }; }
  if (key === "buehne-ohne-gelaender") return { ...excerpt(base!, "Beispiel: Bühne 6 × 4 m ohne Geländer", (p) => p.id === "nivtec_podest_200x100"), level: "baugruppe", kind: "buehne", notes: [PROOF, "Ob ein Geländer nötig ist, hängt von Höhe und Nutzung der Bühne ab."] };
  if (key === "buehne-mit-gelaender") return { ...excerpt(base!, "Beispiel: Bühne 6 × 4 m mit Geländer und Treppe", (p, i) => first(i) && p.layer === "buehne" && !/^(form_klett|globaltruss_skirt)/.test(p.id)), level: "baugruppe", kind: "buehne", notes: [PROOF] };
  if (key === "traversen-dach") return { ...excerpt(base!, "Beispiel: Bühnendach 7 × 5 m", (p) => p.layer === "traversen" && !SPEAKER.test(p.id) && !STAND.test(p.id)), level: "baugruppe", kind: "traversen", notes: [PROOF] };
  if (key === "geruest-foh") return { ...structuredClone(base!), level: "baugruppe", kind: "geruest" };
  if (key === "traversen-bogen") return { ...excerpt(examplePlan(), "Beispiel: Traversenbogen", (p) => p.layer === "traversen"), level: "baugruppe", kind: "traversen", notes: [PROOF] };
  if (key === "venue-saal") {
    const p = examplePlan(); p.name = "Beispiel: Saal mit Foyer"; p.room = { width: 32000, depth: 18000, height: 7000 };
    p.rooms = [{ id: newId(), name: "Saal", pos: [-5000, 0, 0], width: 20000, depth: 16000, height: 7000 }, { id: newId(), name: "Foyer", pos: [10500, 0, 2000], width: 9000, depth: 12000, height: 3500 }];
    for (const i of p.items) { i.pos[0] -= 5000; i.pos[2] -= 4500; if (i.aim) { i.aim[0] -= 5000; i.aim[2] -= 4500; } } return p;
  }
  if (key === "rackblende-signal") return panel("Beispiel: Signalblende", 1, [...Array.from({ length: 8 }, (_, k) => ["xlr3f", `IN ${k + 1}`]), ...Array.from({ length: 2 }, (_, k) => ["rj45", `NET ${k + 1}`])] as [string, string][], cons);
  if (key === "rackblende-strom") return panel("Beispiel: Stromblende", 2, [["cee32m_70", "EIN 32 A"], ...Array.from({ length: 4 }, (_, k) => ["pc_out_d", `AUS ${k + 1}`])] as [string, string][], cons);
  throw new Error("Dieses Beispiel gibt es nicht.");
}
/** Blende mit Steckern in gleichen Abständen, Beschriftung darunter. Ohne Library bleiben runde Löcher */
function panel(name: string, he: number, list: [string, string][], cons?: Connectors | null): Plan {
  const H = he * HE, tall = (c: Pick<Cutout, "type" | "h">) => (c.type === "d" ? 31 : c.h), made = list.map(([con, label]) => { const c = cons?.connectors[con]; return { label, c: c ? socket(con, c) : { type: "d" as const, w: 24, h: 24 } }; });
  const wide = made.map(({ c }) => (c.type === "d" ? 26 : c.w)), gap = (FRONT - 2 * EAR - wide.reduce((a, b) => a + b, 0)) / list.length, cutouts: Cutout[] = [], texts: Text[] = []; let x = EAR + gap / 2;
  made.forEach(({ label, c }, k) => {
    const at = Math.round((x + wide[k] / 2) * 10) / 10, y = Math.round((H / 2 - 3.5) * 10) / 10; x += wide[k] + gap;
    cutouts.push({ id: newId(), ...c, x: at, y, label: "" }); texts.push({ id: newId(), s: label, x: at, y: Math.round((y + tall(c) / 2 + 4) * 10) / 10, h: 4, font: "barlow", b: true });
  });
  return component(name, "rack", "racks", { kind: "blende", he, thick: 2, cutouts, texts });
}

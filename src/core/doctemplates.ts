// Fertige Vorlagen für Dokumente, passend zum offenen Plan. Beschreibung: docs/plaene.md
import type { Block, Doc, Layout } from "./docmodel.ts";
import type { Source } from "./docs.ts";

const BLUE = "#0d5fc8", FOOT = "{Projekt} · {Dokument} · Stand {Stand}";
const layout = (paper: string, blocks: Block[], more: Partial<Layout> = {}): Layout => ({ marginTop: 14, marginRight: 14, marginBottom: 10, marginLeft: 14, fontSize: 9, color: BLUE, paper, footer: FOOT, pageNumbers: true, blocks, ...more });
const cover: Block[] = [
  { type: "logo", height: 16 }, { type: "title", text: "{Projekt}", size: "large" }, { type: "text", text: "{Ort} {Zeitraum}", size: "large" },
  { type: "view", side: "3d", width: 64, spaceTop: 2 },
  { type: "meta", width: 36, rows: [{ label: "Kunde", value: "{Kunde}" }, { label: "Ort", value: "{Ort}" }, { label: "Anschrift", value: "{Anschrift}" }, { label: "Zeitraum", value: "{Zeitraum}" }, { label: "Kontakt", value: "{Ansprechpartner}" }, { label: "Planung", value: "{Erstellt von}" }, { label: "Bühne", value: "{Bühnenmaß}" }, { label: "Bühnenhöhe", value: "{Bühnenhöhe}" }, { label: "Lampen", value: "{Anzahl Lampen}" }, { label: "Universen", value: "{Anzahl Universen}" }, { label: "Gewicht", value: "{Gesamtgewicht}" }] },
  { type: "text", text: "{Beschreibung}", spaceTop: 2 },
];
const page = (title: string, ...blocks: Block[]): Block[] => [{ type: "pagebreak" }, { type: "title", text: title, size: "small" }, ...blocks];
const arrays = (s: Source, one = false): Block[] => {
  // Gespiegelte Arrays mit gleicher Einstellung brauchen nur ein Blatt
  const seen = new Map<string, { id: string; names: string[] }>(); for (const a of s.arrays) { const k = JSON.stringify([a.setup, a.side.elements.map((e) => [e.part.id, e.angle]), Math.round(a.side.low * 20)]), g = seen.get(k); if (g) g.names.push(a.name); else seen.set(k, { id: a.a.frame.id, names: [a.name] }); }
  return [...seen.values()].flatMap(({ id, names }, i) => { const title = names.length > 1 ? names.join(" und ").replace(/ und Line-Array /g, " und ") : names[0]; return [...(one && !i ? [{ type: "title" as const, text: title }] : page(title)), { type: "arrayDraw" as const, array: id, width: 42, height: 118 }, { type: "arrayTable" as const, array: id, width: 58 }, { type: "arrayField" as const, array: id, spaceTop: 2 }, { type: "title" as const, text: "Aufbau", size: "small" as const, spaceTop: 2 }, { type: "arraySteps" as const, array: id }]; });
};
const SAFE = "Planungsunterlage. Sie ersetzt keinen Standsicherheitsnachweis und keine Gefährdungsbeurteilung.\nMaße vor Ort prüfen. Aufbau nur durch sachkundige Personen.";

export interface Template { id: string; name: string; text: string; make(s: Source): Layout; /** ergibt nur damit Sinn */ needs?: (s: Source) => boolean }
const decks = (s: Source) => s.deck > 0, lamps = (s: Source) => s.list.length > 0, rigs = (s: Source) => s.runs.list.some((r) => r.ends), sound = (s: Source) => s.arrays.length > 0;
export const TEMPLATES: Template[] = [
  { id: "mappe", name: "Projektmappe", text: "Deckblatt, alle Ansichten, Bühne, Patch und Line-Array", make: (s) => layout("297x210", [...cover,
    ...(decks(s) ? page("Bühne von oben", { type: "view", side: "oben", part: "unten", dims: true }) : []), ...(rigs(s) ? page("Traversen und Licht von oben", { type: "view", side: "oben", part: "oben", dims: true, names: true, marks: "nr" }) : []),
    ...page("Vorderansicht", { type: "view", side: "vorn", dims: true, names: true }), ...page("Seitenansicht", { type: "view", side: "seite", dims: true }), ...(decks(s) ? page("Bühnenbau", { type: "stage" }) : []),
    ...(lamps(s) ? page("Patch nach Trassen", { type: "patch", by: "trasse" }) : []), ...(rigs(s) ? [{ type: "title", text: "Trassen", size: "small", spaceTop: 5 }, { type: "runs" }] as Block[] : []), ...arrays(s), ...page("Hinweise", { type: "notes", text: SAFE })]) },
  { id: "buehne", name: "Bühnenbauplan", text: "Grundriss mit Maßen, Ansichten, Podeste, Füße und Material", needs: decks, make: () => layout("297x210", [{ type: "title", text: "Bühnenbauplan {Projekt}", size: "small" }, { type: "text", text: "{Bühnenmaß}, Oberkante {Bühnenhöhe}, {Bühnenfläche}, {Anzahl Podeste} Podeste" }, { type: "stage" },
    ...page("Bühne von oben ohne Dach", { type: "view", side: "oben", part: "unten", dims: true }), ...page("Vorderansicht", { type: "view", side: "vorn", dims: true }), ...page("Seitenansicht", { type: "view", side: "seite", dims: true }), ...page("Material Bühne", { type: "material", layer: "buehne" }, { type: "title", text: "Hinweise", size: "small", spaceTop: 4 }, { type: "notes", text: SAFE })]) },
  { id: "patch", name: "Patchplan", text: "Nach Trassen geordnet, davor der Lageplan mit Nummern", needs: lamps, make: (s) => layout("a4", [{ type: "title", text: "Patchplan {Projekt}", size: "small" }, { type: "text", text: "Lampen: {Anzahl Lampen}, Universen: {Anzahl Universen}, Kanäle: {Kanäle}" }, ...(rigs(s) ? [{ type: "view", side: "oben", part: "oben", names: true, marks: "nr", height: 110 } as Block] : []), { type: "patch", by: "trasse", spaceTop: 2 }], { fontSize: 8.5 }) },
  { id: "patch-adresse", name: "Patch nach Adresse", text: "Ein Block je Universum, für Pult und Netzwerk", needs: lamps, make: () => layout("a4", [{ type: "title", text: "Patch nach DMX-Adresse", size: "small" }, { type: "text", text: "{Projekt}" }, { type: "patch", by: "adresse", columns: ["from", "to", "nr", "name", "mode", "n", "run"] }], { fontSize: 8.5 }) },
  { id: "line-array", name: "Line-Array-Blatt", text: "Loch, Pins, Winkel, beschallte Fläche und Ablauf", needs: sound, make: (s) => layout("a4", arrays(s, true)) },
  { id: "ansichten", name: "Ansichten", text: "Oben, vorn, Seite und Perspektive, je eine Seite", make: () => layout("297x210", [{ type: "title", text: "{Projekt}, Perspektive", size: "small" }, { type: "view", side: "3d", height: 160 }, ...page("Draufsicht ohne Dach", { type: "view", side: "oben", part: "unten", dims: true }), ...page("Vorderansicht", { type: "view", side: "vorn", dims: true, names: true }), ...page("Seitenansicht", { type: "view", side: "seite", dims: true })]) },
  { id: "beschreibung", name: "Projektbeschreibung", text: "Angaben, Text, Tabelle und Unterschrift", make: () => layout("a4", [...cover.slice(0, 3), { type: "view", side: "3d", spaceTop: 2 }, { type: "title", text: "Beschreibung", size: "small", spaceTop: 3 }, { type: "text", text: "{Beschreibung}" }, { type: "title", text: "Ablauf", size: "small", spaceTop: 3 }, { type: "table", head: true, cells: [["Wann", "Was", "Wer"], ["", "Aufbau", ""], ["", "Veranstaltung", ""], ["", "Abbau", ""]] }, { type: "signature", spaceTop: 8 }], { marginLeft: 20, marginRight: 20, fontSize: 10 }) },
  { id: "material", name: "Materialliste", text: "Alle Teile nach Ebenen, mit Gewicht", make: () => layout("a4", [{ type: "title", text: "Material {Projekt}", size: "small" }, { type: "text", text: "{Anzahl Teile} Teile, Gewicht {Gesamtgewicht}" }, { type: "material" }]) },
  { id: "leer", name: "Leeres Dokument", text: "Selbst aufbauen", make: () => layout("a4", [{ type: "title", text: "{Projekt}" }, { type: "text", text: "Hier den eigenen Text schreiben." }], { marginLeft: 20, marginRight: 20, fontSize: 10 }) },
];
export const fromTemplate = (t: Template, s: Source): Doc => ({ id: `vorlage-${t.id}`, name: t.name, layout: t.make(s) });

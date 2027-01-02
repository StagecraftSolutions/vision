// Datenformat eines Plans. Maße in mm, x nach rechts, y nach oben, z nach vorn (wie in der Library).
// Ohne Browser nutzbar: Dieser Ordner soll später auch in StageCraft laufen.

import { validShape } from "./arrange.ts";
import { validStock, type Count } from "./sync.ts";
import { validCounts, type Counts } from "./deckparts.ts";
import { validEmitter, validShot, type Emitter, type Shot } from "./effects.ts";
import type { Imported } from "./rackfile.ts";
import { validListen, type Listen } from "./floor.ts";
import { validAbout, validDocs, validRuns, type About, type Doc } from "./docmodel.ts";
import { validGroups, validPaths, validPlanes, type Groups, type MirrorPlane, type Path } from "./groups.ts";
import { validRooms, type Room } from "./rooms.ts";
import { validFace, type Face } from "./panel.ts";
import { validBuy, validExtras, type Extra, type Own } from "./order.ts";
import { validWires, type Wire } from "./wiring.ts";
import type { Sound } from "./sound.ts";
import { validMake, type Make } from "./make.ts";
import { validPatch, type Patch } from "./patch.ts";
import { validHead, validLaser, type Laser, type LaserHead } from "./laser.ts";
import { validPlay, validScreen, type Play, type Screen } from "./screen.ts";
import { validSafety, type Safety } from "./safety.ts";
import { validLight, validLook, type Light, type Look, type Optics, type Side } from "./light.ts";

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

/** Verbindungspunkt: Zwei Punkte rasten ein, wenn `system` gleich ist und die Achsen gegeneinander zeigen (docs/andocken.md) */
export interface Dock {
  id: string;
  system: string;
  origin: Vec3;
  /** zeigt aus dem Teil heraus */
  axis: Vec3;
  /** legt die Drehlage um `axis` fest */
  up: Vec3;
  /** Anschlagpunkt: Richtung von Bügel, Bolzen oder Ring. Zwei starre Glieder greifen nur quer ineinander */
  along?: Vec3;
  /** Zahl der gleichmäßig verteilten Drehlagen, in denen es passt */
  turns: number;
  /** Stecker oder Buchse. Nur zwei Stecker passen nicht zusammen, Traversen ohne Angabe passen zu beidem */
  gender?: "m" | "f";
  /** fährt mit diesem beweglichen Teil mit */
  part?: string;
}
/** Klammer: Mitte und Richtung des Rohrs, das sie greift */
export interface Clamp { id: string; system: string; origin: Vec3; along: Vec3; part?: string }
/** Bewegliches Teil aus der Library: schieben in mm oder drehen in Grad, 0 ist die gezeichnete Lage */
export interface Joint { id: string; name: string; type: "slide" | "hinge"; parent?: string; origin: Vec3; axis: Vec3; min: number; max: number; step?: number; zero?: number; drive?: string;
  /** Bezeichnung nummerierter Rasten: „Loch“ ergibt Loch 1 bei `min` */
  label?: string }
/** Kette zwischen zwei Punkten, gezeichnet in der aktuellen Länge */
export interface Strand { d: number; from: { origin: Vec3; part?: string }; to: { origin: Vec3; part?: string } }
/** Feste Verbindung: eigener Punkt, anderes Objekt, Punkt dort (Verbindungspunkt, Klammer oder Rohr). Bewegungsachsen bleiben frei */
export interface Link { own: string; to: string; at: string }
/** Anschlagart einer Schlinge mit eigenen Klammern und Lastpunkt */
export interface Hitch { id: string; name: string; loadKg?: number; clamps: Clamp[]; docks: Dock[] }
/** Rohr, an dem eine Klammer an beliebiger Stelle sitzen kann */
export interface Rail { id: string; system: string; from: Vec3; to: Vec3 }

export type Layer = "buehne" | "geruest" | "traversen" | "dach" | "licht" | "effekte" | "ton" | "video" | "racks" | "backline" | "gelaende" | "menschen" | "baeume" | "sonstiges";
export const LAYERS: Record<Layer, string> = {
  buehne: "Bühne", geruest: "Gerüst", traversen: "Traversen", dach: "Dach", licht: "Licht", effekte: "Effekte", ton: "Ton", video: "Video", racks: "Racks", backline: "Backline", gelaende: "Gelände", menschen: "Menschen", baeume: "Bäume", sonstiges: "Sonstiges",
};
/** Nur fürs Bild: Menschen und Bäume zählen weder als Material noch als Last */
export const SCENERY: Layer[] = ["menschen", "baeume"];
/** Umgebung des Aufbaus, sie bestimmt nicht, wie groß er im Bild erscheint */
export const AROUND: Layer[] = [...SCENERY, "gelaende"];
export const scenic = (p?: Pick<Part, "layer">) => !!p && SCENERY.includes(p.layer);

/** Eingebaute Formen für Teile ohne Modelldatei. Eigene, vereinfachte Zeichnungen, keine Herstellermodelle. */
export type Shape = "truss" | "corner" | "base" | "lamp" | "movinghead" | "blinder" | "flame" | "jet" | "fogger" | "laser" | "speaker" | "sub" | "shackle" | "holder" | "tube" | "sheet";

/** Maße eines ProCase-Gehäuses für die Zeichnung aus der Rack-Manufaktur (public/assets/case3d.js) */
export interface CaseBody { style: string; w: number; d: number; pad: number; front: number; castor?: number; wheel?: number; dolly?: { w: number; d: number; h: number; wheel: number; partNumber?: string } }
/** Einlage einer Schublade: Rasterschaum oder ein Inlay der Library mit Funkmikrofonen. Leere Kennung: Platz bleibt frei. `off`: nicht eingelegte Arten */
export interface Drawer { foam?: true; inlay?: string; mics?: string[]; packs?: string[]; caps?: string[]; off?: string[] }
const short = (l?: string[]) => l === undefined || (Array.isArray(l) && l.length <= 50 && l.every((x) => typeof x === "string" && x.length <= 100));
const validDrawer = (d: Drawer) => !!d && typeof d === "object" && [undefined, true].includes(d.foam) && (d.inlay === undefined || short([d.inlay])) && [d.mics, d.packs, d.caps, d.off].every(short);
const validLids = (l: Item["lids"]) => !!l && typeof l === "object" && [l.vorn, l.hinten].every((x) => x === undefined || x === true);
/** Einbauraum eines Rackgehäuses. Ursprung des Teils: Mitte der 19-Zoll-Öffnung, Unterkante, Ebene der vorderen Schiene */
export interface Bay {
  he: number;
  /** Deckel als Zubehör, und ob das Gehäuse auf seinem Rollenbrett steht (`withDolly`) */
  lids?: true; dolly?: true;
  /** nutzbare Tiefe ab vorderer Schiene in mm */
  use: number;
  /** hintere Schiene: keine, als Zubehör oder ab Werk eingebaut */
  rear: "keine" | "optional" | "serie";
  /** Verstellbereich der hinteren Schiene in mm ab vorderer Schiene */
  min?: number; max?: number;
  /** Schienen ohne festes Lochraster, Einbau stufenlos */
  free?: true;
  body?: CaseBody;
}
/** Zeichnung der Einbauteile aus der Rack-Manufaktur (public/assets/parts3d.js) */
export interface Kit { kind: string; he: number; dw?: string; shelf?: string; /** Gekürzte Rackwanne: neue Tiefe */ cutLen?: number }
export interface Rig { pan: Joint; tilt: Joint; lens: { origin: Vec3; r: number }; turn?: Joint; doors?: Record<Side, Joint>; /** Weitere Köpfe am selben Gerät */ more?: Head[] }
/** Ein Kopf. `rest`: Pan und Tilt in der Nulllage des Geräts */
export interface Head { pan: Joint; tilt: Joint; lens: { origin: Vec3; r: number }; rest: [number, number] }

/** Traglast an Anschlüssen (Library docs/traglasten.md). `kg` null: kein Wert bekannt. `curve`: Last nach Höhe oder Ausladung, zwischen zwei Punkten ist nichts belegt */
export interface Rated { at: string[]; use: "top" | "hang" | "any"; /** gilt, sobald das Teil selbst an so vielen Punkten hängt */ held?: number; kg: number | null; overPeopleKg?: number; minKg?: number; curve?: { by: "height" | "reach"; origin: Vec3; axis: Vec3; points: [number, number][] } | { by: "joint"; joint: string; points: [number, number][] }; note?: string }

/** Ein Teil, so wie es im Plan verwendet wird. Der Plan behält diesen Stand, bis die Person eine Änderung übernimmt. */
export interface Part {
  id: string;
  name: string;
  layer: Layer;
  size: Vec3;
  weightKg?: number;
  docks: Dock[];
  rails: Rail[];
  /** Klammer: hängt an Rohre dieses Systems. Ursprung des Teils = Mitte des Rohrs */
  clamp?: string;
  /** Klammern mit Lage, wenn es mehrere sind oder sie sich bewegen. `clamp` nennt dann das System der ersten */
  clamps?: Clamp[];
  motion?: Joint[];
  hitches?: Hitch[];
  /** Modell aus der Library (Dateiname), eigene 3D-Datei (Schlüssel in `Plan.files`), eingebaute Form oder Gehäuse nach Maß mit der Frontansicht aus der Library */
  model?: { file: string } | { own: string } | { shape: Shape; arms?: Vec3[] } | { view: string; silver?: boolean } | { kit: Kit } | { holes: [number, number] };
  /** Rackgehäuse: hier lassen sich Teile mit 19-Zoll-Front einbauen */
  bay?: Bay;
  /** Einbauteil mit besonderer Rolle: Blenden dürfen vor einer Wanne sitzen, auf Wannen stehen Geräte (`inner` = Innenbreite) */
  rack?: { role: "blende" | "wanne" | "schublade" | "sysboxx"; /** Innenmaße: Breite, bei Schubladen auch Tiefe und Höhe */ inner?: number; deep?: number; high?: number };
  strands?: Strand[];
  /** Traglast laut Hersteller */
  loadKg?: number;
  /** Bedingung zur Traglast, zum Beispiel ein kleinerer Wert nach anderer Regel */
  loadNote?: string;
  /** Flugrahmen: Programm des Herstellers, mit dem der Aufbau zu prüfen ist */
  planner?: string;
  /** Kompressionsrahmen unter dem untersten Element: höchste Kompressionskraft in kg */
  press?: number;
  /** Traglast je Anschluss, geht vor `loadKg` */
  loads?: Rated[];
  /** Lampe: Öffnungswinkel des Lichtkegels in Grad */
  beam?: number;
  /** Lampe: was sie kann. Ohne Angabe gilt die Tabelle in light.ts */
  optics?: Optics;
  /** Lampe mit Modell aus der Library: Gelenke für Pan, Tilt und Torblenden, dazu die Linse. Gezeichnet leuchtet sie waagerecht nach vorn */
  rig?: Rig;
  /** Lautsprecher: Abstrahlung laut Datenblatt */
  sound?: Sound;
  /** Effektgerät: was austritt, wo und wohin (docs/effekte.md) */
  effect?: Emitter;
  /** Laser: Drehpunkt, Austritt und größter Ablenkwinkel */
  laser?: LaserHead;
  /** LED-Modul: Leuchtfläche (docs/led-wand.md) */
  screen?: Screen;
  /** Lage des Ursprungs: Oberkante (Podest), Unterkante oder Mitte */
  origin: "top" | "bottom" | "center";
  /** Zulässige Flächenlast eines Podests in kN/m² laut Hersteller */
  loadKnM2?: number;
  /** Beinachse ab Außenkante, nur Podeste */
  legInset?: number;
  /** Tatsächliche Ausdehnung um den Ursprung, wenn sie sich nicht aus `size` und `origin` ergibt */
  box?: { min: Vec3; max: Vec3 };
  /** Herkunft oder Annahme zu den Maßen, erscheint bei der Auswahl */
  info?: string;
  /** Eigene Komponente: die Angaben, aus denen sie entsteht */
  make?: Make;
  /** Aus einer GDTF-Datei: Schlüssel in `Plan.files`, Bauform, Name im Austausch und Abstand der Grundplatte vom Ursprung (src/core/gdtf.ts) */
  gdtf?: { file: string; root: string; spec: string; drop: number };
  source: "library" | "beispiel" | "eigen";
}

/** Komponente und Baugruppe liegen im selben Format wie ein Design. Ohne Angabe ist es ein Design */
export type Level = "komponente" | "baugruppe";
export type Kind = "rack" | "traversen" | "geruest" | "buehne" | "sonstiges";
export const KINDS: Record<Kind, string> = { rack: "Rack", traversen: "Traversensystem", geruest: "Gerüst", buehne: "Bühne und Podeste", sonstiges: "Sonstiges" };
/** Stand einer Baugruppe, wie sie im Design gesetzt wurde. Bleibt, bis die Person eine Änderung übernimmt */
export interface Assembly { name: string; kind: Kind; updated: string; items: Item[] }

export interface Item {
  id: string; part: string; pos: Vec3; rot: Quat;
  /** Oberfläche, Traversen, Aussteifungen und Geländer */
  finish?: "schwarz";
  /** Punkt im Raum, auf den eine Lampe zeigt. Ohne Angabe leuchtet sie nach unten */
  aim?: Vec3;
  /** Lichtfarbe #rrggbb */
  color?: string;
  /** Einstellung der Lampe: Dimmer, Kopfstellung, Zoom, Gobo … */
  light?: Light;
  /** Einstellung des Effektgeräts: Reichweite, Dauer, Taste */
  shot?: Shot;
  /** Muster des Lasers: Form, Größe, Bewegung, Helligkeit. `color` ist die Farbe */
  laser?: Laser;
  /** Bild und Helligkeit eines LED-Moduls. Die Farbe tönt das Muster */
  play?: Play;
  /** DMX: Nummer, Modus, Universum und Adresse (src/core/patch.ts) */
  patch?: Patch;
  /** Fangseil des hängenden Geräts (src/core/safety.ts) */
  safety?: Safety;
  /** Stellung der beweglichen Teile, Weg ab gezeichneter Lage */
  joints?: Record<string, number>;
  /** Gewählte Anschlagart */
  hitch?: string;
  /** Rackgehäuse: Abstand der hinteren Schiene in mm ab der vorderen, 0 = ohne. Ohne Angabe gilt der Zustand ab Werk */
  rail?: number;
  /** Library-Blende: Stecker in den Löchern oder Texte des Beschriftungsstreifens */
  face?: Face;
  /** Fest verbunden mit, steht nur an einem der beiden Teile */
  links?: Link[];
  /** Kabel, die an diesem Teil beginnen (src/core/wiring.ts) */
  wires?: Wire[];
  /** Rackgehäuse: aufgesetzte Deckel oder geschlossene Türen */
  lids?: { vorn?: true; hinten?: true };
  /** Einlage der Schublade */
  drawer?: Drawer;
  /** Rackgehäuse: zusätzliches Kleinmaterial (src/core/order.ts) */
  extra?: Extra[];
  /** Gehört zu einer gesetzten Baugruppe: Exemplar, Vorlage (`Plan.assemblies`) und Teil der Vorlage */
  asm?: { id: string; of: string; src: string };
  /** Gehört zu einer Variante und zählt nur, wenn sie gewählt ist */
  option?: { choice: string; value: number };
  /** Innerste Gruppe, zu der das Teil gehört, nur in diesem Plan (`Plan.groups`, src/core/groups.ts) */
  group?: string;
  /** Exemplar einer Vervielfältigung (`Plan.twins`): Nummer und Kennung des Vorbilds */
  twin?: { of: string; n: number; src: string };
  /** Gesperrt: kein Verschieben, Drehen, Verstellen oder Löschen */
  locked?: true;
  /** Gehört zur Venue: trägt und rastet, zählt aber nicht als Material (src/core/house.ts) */
  house?: true;
  /** Aus einer MVR-Datei, für die Rückgabe: Art, Ebene, Name und übergeordnetes Objekt dort, dazu Angaben, die Vision nicht auswertet (XML) */
  mvr?: { tag?: string; layer?: string; name?: string; at?: Record<string, string>; keep?: string; up?: string };
  /** Artikel in StageCraft, wenn mehrere dasselbe Gerät der Library meinen (src/core/sync.ts) */
  article?: string;
}
/** Aus einer eingelesenen MVR-Datei behalten: Klassen, Positionen, Angaben anderer Programme, Ebenen und Dateien dazu (Name im Archiv → Schlüssel in `Plan.files`) */
export interface Mvr { aux?: string; user?: string; layers?: string[]; files?: Record<string, string> }
/** Umschaltbare Varianten, zum Beispiel zwei Beschallungen */
export interface Choice { id: string; name: string; options: string[]; active: number }

/** Vervielfältigung: gespiegelt an der Ebene durch `at` mit der Richtung `by`, oder eine Reihe mit dem Abstand `by`. `plane`: gemeinsame Ebene, `at` und `by` folgen ihr */
export interface Twin { mirror: boolean; at: Vec3; by: Vec3; plane?: string;
  /** Kreis um die Achse `by` durch `at`: Winkel vom ersten bis zum letzten Exemplar, 360 für den ganzen Kreis */ arc?: number; /** Statt in einer Reihe entlang einer Linie */ track?: Track;
  /** Exemplare drehen sich mit Kreis oder Linie */ turn?: boolean; /** Plätze auf Kreis oder Linie */ count?: number }
/** Linie in mm. `rail`: Traverse oder Rohr, zu dem sie gehört. Ohne `gap` verteilen sich die Exemplare zwischen den Rändern `from` und `to` */
export interface Track { pts: Vec3[]; smooth?: true; closed?: true; /** Bögen: ein Punkt auf dem Bogen vom Punkt gleicher Nummer zum nächsten, null ist gerade */ mids?: (Vec3 | null)[]; /** Die Punkte sind aus einem Oval gerechnet */ oval?: Oval; rail?: string; /** Pfad des Plans, von dem die Punkte kommen */ path?: string; from?: number; to?: number; gap?: number }
/** Oval senkrecht zu `by`: Mitte, Richtung der Breite, volle Maße in mm, Beginn und Winkel in Grad. 360 ist das ganze Oval */
export interface Oval { at: Vec3; along: Vec3; wide: number; deep: number; start: number; arc: number }
export interface Plan {
  format: "stagecraft-vision";
  version: 1;
  id: string;
  name: string;
  updated: string;
  level?: Level;
  kind?: Kind;
  /** Location: Räume mit 3D-Modell und Flugpunkten, aus denen sich alle Projekte bedienen (src/core/location.ts) */
  venue?: true;
  /** Verwendete Baugruppen mit ihrem Stand, nach Kennung der Vorlage */
  assemblies?: Record<string, Assembly>;
  /** Eigene 3D-Dateien (GLB, base64), nach Prüfsumme */
  files?: Record<string, string>;
  /** Räume innerhalb der Gesamtfläche `room` (src/core/rooms.ts). Ohne Angabe ist die Fläche selbst der Raum */
  rooms?: Room[];
  /** `source` nimmt später den Raum einer Venue auf: Verweis und 3D-Modell statt nur Länge × Breite × Höhe */
  room: { width: number; depth: number; height: number; source?: { kind: "venue"; ref: string; model?: string } };
  items: Item[];
  parts: Record<string, Part>;
  choices?: Choice[];
  twins?: Record<string, Twin>;
  /** Spiegelebenen, auch ohne dass schon etwas daran gespiegelt ist */
  planes?: Record<string, MirrorPlane>;
  /** Pfade: gezeichnete Linien, an denen sich etwas aufreihen lässt. Auch für Kabelwege gedacht */
  paths?: Record<string, Path>;
  /** Namen und Verschachtelung der Gruppen */
  groups?: Groups;
  /** Nebel, Umgebungslicht und Belichtung der Live-Ansicht */
  look?: Look;
  /** Eigene Preise, Artikelnummern und Bezugsquellen je Artikel (src/core/order.ts) */
  buy?: Record<string, Own>;
  /** Zuschlag für das Fahren der Motoren, zum Beispiel 1.25. Ohne Angabe gilt die ruhende Last */
  lift?: number;
  /** Eigene Mengen statt berechneter (src/core/deckparts.ts) */
  counts?: Counts;
  /** Aus der Rack-Manufaktur übernommen */
  imported?: Imported;
  /** Publikum für die Lautsprecherberechnung: Anfang und Ende in m ab dem Array, Ohrhöhe und Höhenverlauf des Bodens in m. Ohne Angabe schätzt Vision */
  listen?: Listen;
  /** Eigene Namen der Trassen, Schlüssel ist ein Teil der Trasse (src/core/runs.ts) */
  runs?: Record<string, string>;
  /** Angaben zum Projekt für Dokumente, und die Dokumente selbst (src/core/docs.ts) */
  about?: About;
  docs?: Doc[];
  /** Abgleich mit der Materialliste in StageCraft, je Artikel (src/core/sync.ts) */
  stock?: Record<string, Count>;
  mvr?: Mvr;
  /** Hinweise und Annahmen, immer sichtbar */
  notes?: string[];
}

/** Alles, was in der gewählten Variante steht */
export const activeItems = (plan: Plan): Item[] => plan.items.filter((i) => !i.option || (plan.choices?.find((c) => c.id === i.option!.choice)?.active ?? i.option.value) === i.option.value);

/** Ausdehnung eines Teils um seinen Ursprung */
export function extent(p: Part): { min: Vec3; max: Vec3 } {
  if (p.box) return p.box;
  const [w, h, d] = p.size, y = p.origin === "top" ? -h : p.origin === "bottom" ? 0 : -h / 2;
  return { min: [-w / 2, y, -d / 2], max: [w / 2, y + h, d / 2] };
}

export const newId = () => crypto.randomUUID();
export const emptyPlan = (name = "Neuer Plan"): Plan => ({
  format: "stagecraft-vision", version: 1, id: newId(), name, updated: new Date().toISOString(),
  room: { width: 14000, depth: 10000, height: 6000 }, items: [], parts: {},
});

const strings = (x: unknown, max = 2e6) => x === undefined || (typeof x === "string" && x.length <= max), book = (x: unknown) => x === undefined || (!!x && typeof x === "object" && !Array.isArray(x) && Object.values(x).every((v) => typeof v === "string"));
const validMeta = (m: NonNullable<Item["mvr"]>) => !!m && typeof m === "object" && [m.tag, m.layer, m.name, m.keep, m.up].every((x) => strings(x)) && book(m.at);
const validMvr = (m: Mvr) => !!m && typeof m === "object" && [m.aux, m.user].every((x) => strings(x, 2e7)) && (m.layers === undefined || (Array.isArray(m.layers) && m.layers.every((l) => typeof l === "string"))) && book(m.files);
const validBay = (b: Bay) => !!b && [b.he, b.use].every((x) => Number.isFinite(x) && x > 0) && b.he <= 100 && ["keine", "optional", "serie"].includes(b.rear) && [b.min, b.max].every((x) => x === undefined || Number.isFinite(x));
const isVec = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x));

/** Liest eine Plandatei. Wirft mit verständlichem Text, wenn sie nicht passt. */
export function readPlan(text: string): Plan {
  let p: Plan;
  try { p = JSON.parse(text); } catch { throw new Error("Die Datei ist kein lesbares JSON."); }
  if (p?.format !== "stagecraft-vision") throw new Error("Die Datei ist kein Vision-Plan.");
  if (p.version !== 1) throw new Error("Der Plan stammt aus einer neueren Fassung von Vision.");
  const r = p.room;
  if (typeof p.id !== "string" || typeof p.name !== "string" || typeof p.updated !== "string" || !p.parts || !Array.isArray(p.items)
    || !r || ![r.width, r.depth, r.height].every((x) => Number.isFinite(x) && x > 0)) throw new Error("Der Plan ist unvollständig.");
  for (const x of Object.values(p.parts)) if (!isVec(x?.size, 3) || !Array.isArray(x.docks) || !Array.isArray(x.rails) || typeof x.name !== "string" || !(x.layer in LAYERS)) throw new Error("Der Plan enthält ein unlesbares Teil.");
  const placed = (i: Item) => isVec(i?.pos, 3) && isVec(i.rot, 4) && Object.hasOwn(p.parts, i.part);
  for (const i of p.items) if (!placed(i)) throw new Error("Der Plan enthält ein Objekt ohne Teil oder Lage.");
  if ((p.level !== undefined && p.level !== "komponente" && p.level !== "baugruppe") || (p.kind !== undefined && !Object.hasOwn(KINDS, p.kind))) throw new Error("Die Datei hat eine unbekannte Ebene.");
  if (p.level === "komponente" && (p.items.length !== 1 || !p.parts[p.items[0].part].make)) throw new Error("Die Komponente ist unvollständig.");
  for (const x of Object.values(p.parts)) if (x.make !== undefined && !validMake(x.make)) throw new Error("Der Plan enthält eine unlesbare eigene Komponente.");
  for (const x of Object.values(p.parts)) if (x.bay !== undefined && !validBay(x.bay)) throw new Error("Der Plan enthält ein unlesbares Rackgehäuse.");
  if (p.items.some((i) => i.rail !== undefined && !(Number.isFinite(i.rail) && i.rail >= 0))) throw new Error("Der Plan enthält ein unlesbares Objekt.");
  if (p.items.some((i) => i.face !== undefined && !validFace(i.face)) || Object.values(p.assemblies ?? {}).some((a) => a?.items?.some?.((i) => i?.face !== undefined && !validFace(i.face)))) throw new Error("Der Plan enthält ein unlesbares Steckerfeld.");
  if ([p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => i?.wires !== undefined && !validWires(i.wires)))) throw new Error("Der Plan enthält eine unlesbare Verkabelung.");
  if (p.buy !== undefined && !validBuy(p.buy)) throw new Error("Der Plan enthält unlesbare Angaben zum Einkauf.");
  if ([p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => i?.extra !== undefined && !validExtras(i.extra)))) throw new Error("Der Plan enthält unlesbares Kleinmaterial.");
  if ([p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => (i?.drawer !== undefined && !validDrawer(i.drawer)) || (i?.lids !== undefined && !validLids(i.lids))))) throw new Error("Der Plan enthält ein unlesbares Rack.");
  if (Object.values(p.parts).some((x) => x.effect !== undefined && !validEmitter(x.effect)) || p.items.some((i) => i.shot !== undefined && !validShot(i.shot))) throw new Error("Der Plan enthält ein unlesbares Effektgerät.");
  if (Object.values(p.parts).some((x) => x.laser !== undefined && !validHead(x.laser)) || [p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => i?.laser !== undefined && !validLaser(i.laser)))) throw new Error("Der Plan enthält einen unlesbaren Laser.");
  if (Object.values(p.parts).some((x) => x.screen !== undefined && !validScreen(x.screen)) || [p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => i?.play !== undefined && !validPlay(i.play)))) throw new Error("Der Plan enthält eine unlesbare LED-Wand.");
  if ([p.items, ...Object.values(p.assemblies ?? {}).map((a) => a?.items)].some((l) => l?.some?.((i) => i?.safety !== undefined && !validSafety(i.safety)))) throw new Error("Der Plan enthält ein unlesbares Fangseil.");
  if (p.items.some((i) => i.patch !== undefined && !validPatch(i.patch))) throw new Error("Der Plan enthält unlesbare DMX-Adressen.");
  if ((p.mvr !== undefined && !validMvr(p.mvr)) || p.items.some((i) => i.mvr !== undefined && !validMeta(i.mvr)) || Object.values(p.parts).some((x) => x.gdtf !== undefined && !([x.gdtf?.file, x.gdtf?.root, x.gdtf?.spec].every((t) => typeof t === "string") && Number.isFinite(x.gdtf.drop)))) throw new Error("Der Plan enthält unlesbare Angaben aus MVR oder GDTF.");
  if (p.counts !== undefined && !validCounts(p.counts)) throw new Error("Der Plan enthält unlesbare Mengen.");
  if (p.lift !== undefined && !(Number.isFinite(p.lift) && p.lift >= 1 && p.lift <= 3)) throw new Error("Der Plan enthält einen unlesbaren Zuschlag für Motoren.");
  if (p.stock !== undefined && !validStock(p.stock)) throw new Error("Der Plan enthält einen unlesbaren Abgleich mit StageCraft.");
  if (p.items.some((i) => i.article !== undefined && typeof i.article !== "string")) throw new Error("Der Plan enthält ein unlesbares Objekt.");
  if (p.venue !== undefined && (p.venue !== true || p.level)) throw new Error("Der Plan enthält eine unlesbare Location.");
  if (p.rooms !== undefined && !validRooms(p.rooms)) throw new Error("Der Plan enthält unlesbare Räume.");
  if (p.files && !Object.values(p.files).every((f) => typeof f === "string")) throw new Error("Der Plan enthält eine unlesbare 3D-Datei.");
  for (const a of Object.values(p.assemblies ?? {})) if (typeof a?.name !== "string" || typeof a.updated !== "string" || !Object.hasOwn(KINDS, a.kind) || !Array.isArray(a.items) || !a.items.every((i) => typeof i?.id === "string" && placed(i))) throw new Error("Der Plan enthält eine unlesbare Baugruppe.");
  for (const i of p.items) if (i.asm && (typeof i.asm.id !== "string" || typeof i.asm.src !== "string" || !Object.hasOwn(p.assemblies ?? {}, i.asm.of))) throw new Error("Der Plan enthält ein Objekt ohne seine Baugruppe.");
  for (const x of Object.values(p.parts)) if (x.box && (!isVec(x.box.min, 3) || !isVec(x.box.max, 3))) throw new Error("Der Plan enthält ein unlesbares Teil.");
  for (const i of p.items) if ((i.aim && !isVec(i.aim, 3)) || (i.color && !/^#[0-9a-f]{6}$/i.test(i.color)) || (i.option && (typeof i.option.choice !== "string" || !Number.isInteger(i.option.value)))) throw new Error("Der Plan enthält ein unlesbares Objekt.");
  if (p.items.some((i) => i.light !== undefined && !validLight(i.light)) || (p.look !== undefined && !validLook(p.look))) throw new Error("Der Plan enthält unlesbare Lichteinstellungen.");
  if (p.items.some((i) => (i.joints !== undefined && !(i.joints && typeof i.joints === "object" && Object.values(i.joints).every((x) => Number.isFinite(x)))) || (i.hitch !== undefined && typeof i.hitch !== "string"))) throw new Error("Der Plan enthält ein unlesbares Objekt.");
  if (p.items.some((i) => (i.group !== undefined && typeof i.group !== "string") || (i.locked !== undefined && i.locked !== true) || (i.house !== undefined && i.house !== true))) throw new Error("Der Plan enthält ein unlesbares Objekt.");
  for (const t of Object.values(p.twins ?? {})) if (typeof t?.mirror !== "boolean" || !isVec(t.at, 3) || !isVec(t.by, 3) || !t.by.some((x) => x) || !validShape(t)) throw new Error("Der Plan enthält eine unlesbare Vervielfältigung.");
  if (p.items.some((i) => i.twin !== undefined && !(Object.hasOwn(p.twins ?? {}, i.twin.of) && Number.isInteger(i.twin.n) && typeof i.twin.src === "string"))) throw new Error("Der Plan enthält eine unlesbare Vervielfältigung.");
  if (p.items.some((i) => i.links !== undefined && !(Array.isArray(i.links) && i.links.every((l) => [l?.own, l?.to, l?.at].every((x) => typeof x === "string"))))) throw new Error("Der Plan enthält unlesbare Verbindungen.");
  if (p.paths !== undefined && !validPaths(p.paths)) throw new Error("Der Plan enthält einen unlesbaren Pfad.");
  if (p.planes !== undefined && !validPlanes(p.planes)) throw new Error("Der Plan enthält eine unlesbare Spiegelebene.");
  if (p.groups !== undefined && !validGroups(p.groups)) throw new Error("Der Plan enthält unlesbare Gruppen.");
  if (p.choices && !(Array.isArray(p.choices) && p.choices.every((c) => typeof c?.id === "string" && typeof c.name === "string" && Array.isArray(c.options) && c.options.every((o) => typeof o === "string") && Number.isInteger(c.active)))) throw new Error("Der Plan enthält unlesbare Varianten.");
  if (p.imported !== undefined && ![p.imported?.app, p.imported?.id, p.imported?.updated, p.imported?.at].every((x) => typeof x === "string")) throw new Error("Der Plan enthält eine unlesbare Herkunft.");
  if (p.runs !== undefined && !validRuns(p.runs)) throw new Error("Der Plan enthält unlesbare Namen von Trassen.");
  if (p.about !== undefined && !validAbout(p.about)) throw new Error("Der Plan enthält unlesbare Projektangaben.");
  if (p.docs !== undefined && !validDocs(p.docs)) throw new Error("Der Plan enthält ein unlesbares Dokument.");
  if (p.listen !== undefined && !validListen(p.listen)) throw new Error("Der Plan enthält eine unlesbare Publikumsfläche.");
  if (p.notes && !(Array.isArray(p.notes) && p.notes.every((n) => typeof n === "string"))) throw new Error("Der Plan enthält unlesbare Hinweise.");
  return p;
}

/** Materialliste der gewählten Variante: Anzahl je Teil und Oberfläche, nach Ebene */
export function materials(plan: Plan): { layer: Layer; rows: { part: Part; count: number; finish?: string }[] }[] {
  const n = new Map<string, { id: string; finish?: string; count: number }>();
  for (const i of activeItems(plan)) if (!i.house && !scenic(plan.parts[i.part])) { const k = `${i.part}|${i.finish ?? ""}`, r = n.get(k) ?? { id: i.part, finish: i.finish, count: 0 }; r.count++; n.set(k, r); }
  return (Object.keys(LAYERS) as Layer[]).map((layer) => ({
    layer,
    rows: [...n.values()].map(({ id, count, finish }) => ({ part: plan.parts[id], count, ...(finish ? { finish } : {}) })).filter((r) => r.part.layer === layer)
      .sort((a, b) => a.part.name.localeCompare(b.part.name, "de", { numeric: true })),
  })).filter((g) => g.rows.length);
}

/** JSON mit sortierten Feldern. StageCraft gibt Gespeichertes mit anderer Reihenfolge der Felder zurück, gleich ist es trotzdem */
export const canon = (x: unknown): string => JSON.stringify(x, (_, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** Teile, deren Stand im Plan nicht mehr dem der Library entspricht, mit den geänderten Angaben */
export function changedParts(plan: Plan, current: Map<string, Part>): { old: Part; now: Part; fields: string[] }[] {
  const label: Partial<Record<keyof Part, string>> = { name: "Name", size: "Maße", weightKg: "Gewicht", docks: "Verbindungspunkte", rails: "Rohre", model: "3D-Modell", layer: "Ebene", clamp: "Klammer", clamps: "Klammern", motion: "Beweglichkeit", hitches: "Anschlagarten", strands: "Ketten", loadKg: "Traglast", loadNote: "Hinweis zur Traglast", loads: "Traglast je Anschluss", loadKnM2: "Flächenlast", legInset: "Beinlage", origin: "Ursprung", box: "Ausdehnung", optics: "Lichtdaten", sound: "Abstrahlung", screen: "Leuchtfläche", rig: "Gelenke der Lampe", make: "Aufbau", bay: "Einbauraum", rack: "Rackeinbau" };
  const used = new Set(plan.items.map((i) => i.part));
  return Object.values(plan.parts).flatMap((old) => {
    const now = current.get(old.id);
    if (!now || !used.has(old.id)) return [];
    const fields = (Object.keys(label) as (keyof Part)[]).filter((k) => canon(old[k]) !== canon(now[k])).map((k) => label[k]!);
    return fields.length ? [{ old, now, fields }] : [];
  });
}

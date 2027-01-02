// Regeln für Entwurf und Datei: Änderungen liegen sofort als Entwurf im Browser, in die Datei schreibt erst „Speichern“. Ohne Browser nutzbar.
import { examplePlan } from "./example.ts";
import { canon, changedParts, type Part, type Plan } from "./plan.ts";

/** Die frühere Bühne M steht nicht mehr zur Wahl, aus ihrer Datei entstehen Beispiele der Startseite (starts.ts). */
/** Mitgelieferte Beispiele: Datei in public/vorlagen und Aufschrift. `einfach` entsteht im Code */
export const TEMPLATES: [string, string][] = [["buehne_l", "Bühne L, 9 × 7 m"], ["festival", "Festivalbühne, 12 × 10 m"], ["beispiel_delay", "Delay-Tower aus Layher-Gerüst"], ["beispiel_distanzstange", "Boxen auf Distanzstangen"], ["beispiel_gabellift", "Traverse auf Gabelliften"], ["beispiel_effekte", "Flammen, CO₂ und Nebel"], ["einfach", "Einfaches Beispiel"]];
/** Beispiel, mit dem Vision ohne eigenen Plan beginnt */
export const START = "buehne_l";

/** Was die Ablage über einen Plan weiß, neben dem Plan selbst */
export interface Filed {
  /** Dateiname im Ordner, leer ohne Datei */
  file: string;
  /** Prüfsumme des Standes in der Datei, bei einem Beispiel des unveränderten Beispiels */
  sum?: string;
  /** `updated` der Datei, wie sie dieser Browser zuletzt gesehen hat */
  base?: string;
  /** weicht vom Stand in der Datei ab */
  dirty?: boolean;
  /** Entwurf zu diesem Beispiel, noch kein eigener Plan */
  example?: string;
  how?: "ordner" | "datei" | "download" | "stagecraft";
  /** Einzelne Datei auf dem Gerät, ohne Ordner */
  handle?: FileSystemFileHandle;
}

/** Prüfsumme über den Inhalt, unabhängig von Zeitstempel und Reihenfolge der Felder */
export function stamp(plan: Plan): string {
  const s = canon({ ...plan, updated: "" }); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${s.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** Datei im Ordner gegen den Stand im Browser: übernehmen, gleich, Entwurf ist weiter (`behalten`) oder beide geändert (`konflikt`) */
export function compare(file: Plan, mine?: Filed & { plan: Plan }): "nehmen" | "gleich" | "behalten" | "konflikt" {
  if (!mine) return "nehmen";
  if (stamp(file) === stamp(mine.plan)) return "gleich";
  if (mine.dirty) return file.updated === mine.base ? "behalten" : "konflikt";
  return file.updated >= mine.plan.updated ? "nehmen" : "behalten";
}

const NAMES: [RegExp, string][] = [[/^Bühne L: 9 × 7 m/, "buehne_l"], [/^Festivalbühne: 12 × 10 m/, "festival"], [/^Beispiel: Delay-Tower aus Layher-Gerüst$/, "beispiel_delay"], [/^Beispiel: Boxen auf Distanzstangen$/, "beispiel_distanzstange"], [/^Beispiel: Traverse auf zwei Gabelliften$/, "beispiel_gabellift"], [/^Beispiel: Flammen, CO₂ und Nebel$/, "beispiel_effekte"], [/^Beispiel: Bühne 6 × 4 m$/, "einfach"]];
/** Einträge aus früheren Fassungen einordnen: Kopien der Beispiele lagen dort als eigene Pläne, ohne Kennzeichen */
export function classify(r: Filed & { plan: Plan }): Filed {
  if (r.dirty !== undefined) return r;
  if (r.file) return { file: r.file, sum: stamp(r.plan), base: r.plan.updated, dirty: false, how: "ordner" };
  const example = r.plan.level ? undefined : NAMES.find(([n]) => n.test(r.plan.name))?.[1];
  return { file: "", dirty: true, ...(example ? { example } : {}) };
}

/** Ob ein Entwurf gegenüber dem Beispiel nichts Eigenes enthält. Teile zählen nicht, die kommen aus der Library */
export function plain(draft: Plan, fresh: Plan): boolean {
  const bare = (p: Plan) => stamp({ ...p, id: "", parts: {}, notes: [] }), rough = (p: Plan) => JSON.stringify([p.name, p.room, p.items.map((i) => [i.part, i.pos, i.rot])]);
  // Das einfache Beispiel vergibt bei jedem Öffnen neue Kennungen
  return bare(draft) === bare(fresh) || (rough(draft) === rough(examplePlan()) && draft.items.every((i) => !i.color && !i.light && !i.joints && !i.links && !i.group && !i.locked) && !draft.look);
}

/** Bringt ein unverändertes Beispiel auf den Stand der Library, wenn sie neuer ist als das Beispiel */
export function freshen(plan: Plan, parts: Map<string, Part>, date: string): boolean {
  if (!(Date.parse(date) > Date.parse(plan.updated))) return false;
  const c = changedParts(plan, parts); for (const { now } of c) plan.parts[now.id] = structuredClone(now);
  return c.length > 0;
}

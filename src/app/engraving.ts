// Schriften für Texte auf Blenden: laden beim ersten Gebrauch, danach zeichnen Ansicht, 3D, PDF und DXF mit denselben Umrissen.
import { Engraver } from "../core/engrave.ts";
import type { Text } from "../core/panel.ts";

export const engraver = new Engraver();
const wait = new Map<string, Promise<boolean>>();
function font(file: string): Promise<boolean> {
  let p = wait.get(file);
  if (!p) wait.set(file, p = Promise.all([import("opentype.js"), fetch(`/assets/gravur/${file}.woff`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })]).then(([ot, data]) => { engraver.add(file, (ot.default ?? ot).parse(data)); return true; }).catch(() => { wait.delete(file); return false; }));
  return p;
}
/** Lädt, was fehlt. true: Alle Schriften sind da */
export const ready = (texts: Text[]): Promise<boolean> => Promise.all(engraver.missing(texts).map(font)).then((r) => r.every(Boolean));

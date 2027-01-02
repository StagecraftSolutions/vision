// Katalog für die Teileauswahl: Ordner der Library, Suche und Zuordnung der Teile. Ohne Browser nutzbar.
import type { Layer, Part } from "./plan.ts";
import { casesOf, fromArticle, placeable, type Article } from "./parts.ts";

/** Ordner, wie die Library sie unter categories.json ausgibt */
export interface Category { id: string; name: string; icon?: string; children?: Category[] }
export interface Entry {
  id: string; name: string; folder: string;
  /** Namen der Ordner von oben nach unten, falls der Ordnerbaum der Library fehlt */
  path: string[];
  maker?: string; no?: string; kg?: number;
  /** null: Die Library kennt noch keine Maße, das Teil lässt sich nicht setzen */
  part: Part | null;
}
export interface Folder { id: string; name: string; icon: string; count: number; kids: Folder[] }

/** Ordner der eingebauten Teile */
const OWN: Partial<Record<Layer, [string, string[]]>> = {
  traversen: ["rigging/traversen", ["Rigging & Stative", "Traversen"]], licht: ["licht/scheinwerfer", ["Licht", "Scheinwerfer"]], effekte: ["licht/effekte", ["Licht", "Effekte"]],
  ton: ["rigging/hebezeuge", ["Rigging & Stative", "Kettenzüge"]], buehne: ["buehne/gelaender-treppen", ["Bühne & Podeste", "Geländer, Treppen & Stoff"]],
  backline: ["backline/verstaerker", ["Backline", "Verstärker & Boxen"]], gelaende: ["gelaende/zelte", ["Gelände", "Zelte & Pavillons"]], menschen: ["umgebung/menschen", ["Menschen & Bäume", "Menschen"]], baeume: ["umgebung/baeume", ["Menschen & Bäume", "Bäume"]],
};
export const ownEntry = (p: Part): Entry => { const [folder, path] = OWN[p.layer] ?? ["sonstiges", ["Sonstiges"]]; return { id: p.id, name: p.name, folder, path, ...(p.weightKg ? { kg: p.weightKg } : {}), part: p }; };
/** Einträge zu einem Artikel, bei Gehäusen einer je Bauhöhe, leer für alles ohne eigenen Platz im Raum (Kabel, Stecker, Einbauteile, Füße) */
export function entries(a: Article): Entry[] {
  if (!placeable(a)) return [];
  const base = { folder: a.category, path: a.categoryNames ?? a.category.split("/"), ...(a.manufacturer ? { maker: a.manufacturer } : {}) };
  if (a.kind === "case") return casesOf(a).map(({ part, no }) => ({ ...base, id: part.id, name: part.name, part, ...(no ? { no } : {}) }));
  return [{ ...base, id: a.id, name: a.name, part: fromArticle(a), ...(a.partNumber ? { no: a.partNumber } : {}), ...(a.weightKg ? { kg: a.weightKg } : {}) }];
}

/** Ordnerbaum in der Reihenfolge der Library, mit Anzahl. Leere Ordner bleiben weg, unbekannte kommen ans Ende */
export function folders(tree: Category[], list: Entry[]): Folder[] {
  const nodes = new Map<string, Folder>(), roots: Folder[] = [];
  const make = (id: string, name: string, icon: string) => {
    const n: Folder = { id, name, icon, count: 0, kids: [] }, up = nodes.get(id.slice(0, id.lastIndexOf("/")));
    nodes.set(id, n); (id.includes("/") && up ? up.kids : roots).push(n); return n;
  };
  const walk = (cs: Category[], parent: string) => { for (const c of cs) { const id = parent ? `${parent}/${c.id}` : c.id; make(id, c.name, parent ? "" : c.icon ?? "ordner"); walk(c.children ?? [], id); } };
  walk(tree, "");
  for (const e of list) e.folder.split("/").forEach((_, i, all) => { const id = all.slice(0, i + 1).join("/"); (nodes.get(id) ?? make(id, e.path[i] ?? all[i], i ? "" : id)).count++; });
  const used = (fs: Folder[]): Folder[] => fs.filter((f) => f.count).map((f) => ({ ...f, kids: used(f.kids) }));
  return used(roots);
}

export const inside = (folder: string, of: string | null) => of === null || folder === of || folder.startsWith(`${of}/`);
/** „2,5 m“, „2.5m“ und „2,50 m“ sollen dasselbe finden */
const fold = (s: string) => s.toLowerCase().replace(/,(?=\d)/g, ".").replace(/(\.\d*?)0+(?=\s*m\b)/g, "$1").replace(/\.(?=\s*m\b)/g, "").replace(/(\d)\s+(?=(mm|cm|m|kg|he|w)(?![a-zäöüß]))/g, "$1");
export function search(list: Entry[], text: string, folder: string | null): Entry[] {
  const words = fold(text.trim()).split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (!inside(e.folder, folder)) return false;
    if (!words.length) return true;
    const t = fold([e.name, e.maker, e.no, ...e.path].filter(Boolean).join(" "));
    return words.every((w) => t.includes(w));
  }).sort((a, b) => Number(!a.part) - Number(!b.part) || a.name.localeCompare(b.name, "de", { numeric: true }));
}

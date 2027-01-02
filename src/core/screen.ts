// LED-Wände: Leuchtfläche eines Moduls, was darauf läuft und welche Module zusammen ein Bild zeigen. Ohne Browser nutzbar. Beschreibung: docs/led-wand.md
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Vec3 } from "./plan.ts";

/** Leuchtfläche aus der Library: Mitte, Breite und Höhe in mm, Bildpunkte. Zeigt nach vorn (z) */
export interface Screen { origin: Vec3; size: [number, number]; px: [number, number] }
/** Eigener Inhalt. Im Plan stehen nur Kennung, Art und Name, das Bild selbst hält src/app/feeds.ts */
export interface Media { id: string; kind: keyof typeof SOURCES; name: string }
export const SOURCES = { bild: "Bild", video: "Video", kamera: "Kamera", fenster: "Fenster", ndi: "NDI" } as const;
/** Wie eigener Inhalt auf die Wand passt: bis an den Rand und beschnitten, ganz zu sehen mit schwarzem Rand, oder verzerrt */
export const FITS = { voll: "Füllen", ganz: "Einpassen", strecken: "Strecken" } as const;
export type Fit = keyof typeof FITS;
/** Ausschnitt des Quellbilds als Anteil seiner Breite und Höhe: links, oben, Breite, Höhe. Darf überstehen, dort bleibt die Wand schwarz */
export type Region = [number, number, number, number];
/** Einstellung am Modul, nur abweichende Werte. `dim` 0 bis 100 %, `media`, `fit` und `map` gelten bei `show` = eigen, `map` geht vor `fit` */
export interface Play { show?: Show; dim?: number; media?: Media; fit?: Fit; map?: Region }
/** Eigene Muster, gezeichnet in src/app/screens.ts. Reihenfolge = Nummer dort */
export const SHOWS = { verlauf: "Farbverlauf", strahlen: "Strahlen", wellen: "Wellen", test: "Testbild", weiss: "Weiß", aus: "Aus", eigen: "Eigener Inhalt" } as const;
export type Show = keyof typeof SHOWS;
/** Vollständige Einstellung. `media`, `fit` und `map` nur, solange eigener Inhalt läuft */
export interface Playing { show: Show; dim: number; fit?: Fit; media?: Media; map?: Region }
export const play = (i: Pick<Item, "play">): Playing => ({ show: i.play?.show ?? "verlauf", dim: Math.min(100, Math.max(0, i.play?.dim ?? 60)), ...(i.play?.show === "eigen" ? { fit: i.play.fit ?? "voll", ...(i.play.media ? { media: i.play.media } : {}), ...(i.play.map ? { map: i.play.map } : {}) } : {}) });
/** Ausschnitt des Bilds, den eine Wand zeigt */
export function region(p: Pick<Playing, "fit" | "map">, wall: [number, number], pic: [number, number]): Region {
  if (p.map) return p.map; const fit = p.fit ?? "voll", k = wall[0] / wall[1] / (pic[0] / pic[1]), [w, h] = fit === "strecken" ? [1, 1] : fit === "voll" ? [Math.min(1, k), Math.min(1, 1 / k)] : [Math.max(1, k), Math.max(1, 1 / k)];
  return [(1 - w) / 2, (1 - h) / 2, w, h];
}

/** Zusammenhängende Fläche gleich ausgerichteter Module. Ursprung ist die Mitte des umschließenden Rechtecks */
export interface Wall { items: Item[]; at: Vector3; right: Vector3; up: Vector3; out: Vector3; size: [number, number]; px: [number, number]; play: Playing; color?: string }
/** Fasst Module zu Wänden zusammen: gleiche Ebene, Kante an Kante, gleiche Einstellung */
export function walls(items: Item[], parts: Record<string, Part>): Wall[] {
  const list = items.filter((i) => parts[i.part].screen).map((item) => {
    const s = parts[item.part].screen!, q = new Quaternion(...item.rot), at = new Vector3(...s.origin).applyQuaternion(q).add(new Vector3(...item.pos));
    return { item, s, at, right: new Vector3(1, 0, 0).applyQuaternion(q), up: new Vector3(0, 1, 0).applyQuaternion(q), out: new Vector3(0, 0, 1).applyQuaternion(q), key: JSON.stringify([play(item), item.color ?? ""]) };
  });
  const touch = (a: (typeof list)[number], b: (typeof list)[number]) => {
    if (a.key !== b.key || a.right.dot(b.right) < 0.9999 || a.up.dot(b.up) < 0.9999) return false;
    const d = b.at.clone().sub(a.at), x = Math.abs(d.dot(a.right)) - (a.s.size[0] + b.s.size[0]) / 2, y = Math.abs(d.dot(a.up)) - (a.s.size[1] + b.s.size[1]) / 2;
    return Math.abs(d.dot(a.out)) < 5 && x < 5 && y < 5 && (x < -5 || y < -5);   // an einer Kante, nicht nur an einer Ecke
  };
  const out: Wall[] = [], left = new Set(list);
  for (const first of list) {
    if (!left.delete(first)) continue; const mine = [first];
    for (const a of mine) for (const b of [...left]) if (touch(a, b)) { left.delete(b); mine.push(b); }
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const m of mine) [first.right, first.up].forEach((axis, k) => { const c = m.at.clone().sub(first.at).dot(axis); lo[k] = Math.min(lo[k], c - m.s.size[k] / 2); hi[k] = Math.max(hi[k], c + m.s.size[k] / 2); });
    const size = [hi[0] - lo[0], hi[1] - lo[1]].map(Math.round) as [number, number];
    out.push({ items: mine.map((m) => m.item), at: first.at.clone().addScaledVector(first.right, (lo[0] + hi[0]) / 2).addScaledVector(first.up, (lo[1] + hi[1]) / 2), right: first.right, up: first.up, out: first.out, size,
      px: size.map((x, k) => Math.round((x * first.s.px[k]) / first.s.size[k])) as [number, number], play: play(first.item), ...(first.item.color ? { color: first.item.color } : {}) });
  }
  return out;
}

const vec = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x));
export const validScreen = (s: Screen) => !!s && vec(s.origin, 3) && vec(s.size, 2) && vec(s.px, 2) && [...s.size, ...s.px].every((x) => x > 0);
export const validPlay = (p: Play) => !!p && typeof p === "object" && Object.keys(p).every((k) => ["show", "dim", "media", "fit", "map"].includes(k)) && (p.show === undefined || Object.hasOwn(SHOWS, p.show)) && (p.dim === undefined || (Number.isFinite(p.dim) && p.dim >= 0 && p.dim <= 100))
  && (p.map === undefined || (vec(p.map, 4) && p.map[2] > 0 && p.map[3] > 0 && p.map.every((x) => Math.abs(x) <= 100)))
  && (p.fit === undefined || Object.hasOwn(FITS, p.fit)) && (p.media === undefined || (!!p.media && typeof p.media === "object" && Object.hasOwn(SOURCES, p.media.kind) && [p.media.id, p.media.name].every((x) => typeof x === "string" && x.length <= 200)));

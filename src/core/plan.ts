// Datenformat eines Plans. Maße in mm, x nach rechts, y nach oben, z nach vorn (wie in der Library).
// Ohne Browser nutzbar: Dieser Ordner soll später auch in StageCraft laufen.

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
  /** Zahl der gleichmäßig verteilten Drehlagen, in denen es passt */
  turns: number;
}
/** Rohr, an dem eine Klammer an beliebiger Stelle sitzen kann */
export interface Rail { id: string; system: string; from: Vec3; to: Vec3 }

export type Layer = "buehne" | "traversen" | "licht" | "ton" | "video" | "racks" | "sonstiges";
export const LAYERS: Record<Layer, string> = {
  buehne: "Bühne", traversen: "Traversen", licht: "Licht", ton: "Ton", video: "Video", racks: "Racks", sonstiges: "Sonstiges",
};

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
  /** Modell aus der Library (Dateiname) oder eingebaute Form */
  model?: { file: string } | { shape: "truss" | "corner" | "base" | "lamp"; arms?: Vec3[] };
  /** Lage des Ursprungs: Oberkante (Podest), Unterkante oder Mitte */
  origin: "top" | "bottom" | "center";
  /** Beinachse ab Außenkante, nur Podeste */
  legInset?: number;
  source: "library" | "beispiel";
}

export interface Item { id: string; part: string; pos: Vec3; rot: Quat }

export interface Plan {
  format: "stagecraft-vision";
  version: 1;
  id: string;
  name: string;
  updated: string;
  /** `source` nimmt später den Raum einer Venue auf: Verweis und 3D-Modell statt nur Länge × Breite × Höhe */
  room: { width: number; depth: number; height: number; source?: { kind: "venue"; ref: string; model?: string } };
  items: Item[];
  parts: Record<string, Part>;
}

export const newId = () => crypto.randomUUID();
export const emptyPlan = (name = "Neuer Plan"): Plan => ({
  format: "stagecraft-vision", version: 1, id: newId(), name, updated: new Date().toISOString(),
  room: { width: 14000, depth: 10000, height: 6000 }, items: [], parts: {},
});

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
  for (const i of p.items) if (!isVec(i?.pos, 3) || !isVec(i.rot, 4) || !Object.hasOwn(p.parts, i.part)) throw new Error("Der Plan enthält ein Objekt ohne Teil oder Lage.");
  return p;
}

/** Materialliste: Anzahl je Teil, nach Ebene */
export function materials(plan: Plan): { layer: Layer; rows: { part: Part; count: number }[] }[] {
  const n = new Map<string, number>();
  for (const i of plan.items) n.set(i.part, (n.get(i.part) ?? 0) + 1);
  return (Object.keys(LAYERS) as Layer[]).map((layer) => ({
    layer,
    rows: [...n].map(([id, count]) => ({ part: plan.parts[id], count })).filter((r) => r.part.layer === layer)
      .sort((a, b) => a.part.name.localeCompare(b.part.name, "de", { numeric: true })),
  })).filter((g) => g.rows.length);
}

/** Teile, deren Stand im Plan nicht mehr dem der Library entspricht, mit den geänderten Angaben */
export function changedParts(plan: Plan, current: Map<string, Part>): { old: Part; now: Part; fields: string[] }[] {
  const label: Partial<Record<keyof Part, string>> = { name: "Name", size: "Maße", weightKg: "Gewicht", docks: "Verbindungspunkte", rails: "Rohre", model: "3D-Modell", layer: "Ebene", clamp: "Klammer", legInset: "Beinlage", origin: "Ursprung" };
  const used = new Set(plan.items.map((i) => i.part));
  return Object.values(plan.parts).flatMap((old) => {
    const now = current.get(old.id);
    if (!now || !used.has(old.id)) return [];
    const fields = (Object.keys(label) as (keyof Part)[]).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(now[k])).map((k) => label[k]!);
    return fields.length ? [{ old, now, fields }] : [];
  });
}

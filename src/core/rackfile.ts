// Projekte der Rack-Manufaktur lesen. Aus jedem Projekt wird eine Baugruppe der Art „Rack“. Die Datei selbst bleibt unberührt,
// ihr Inhalt fährt in `Plan.imported` mit, damit später dargestellt werden kann, was Vision heute noch nicht zeigt. Beschreibung: docs/rack-manufaktur.md
import { Quaternion, Vector3 } from "three";
import { build, socket, type Cutout, type Make } from "./make.ts";
import { fitsD, FONTS, gridOf, pitchOf, resize, type Connectors, type Face, type Plug, type Text } from "./panel.ts";
import type { Article } from "./parts.ts";
import { emptyPlan, extent, newId, type Item, type Part, type Plan, type Vec3 } from "./plan.ts";
import { FLOOR, HE, face, railOf, seat, shorten, units, type Side } from "./rack.ts";
import { blech, isSys, open, rowsOf, takes, used, WIDE, type Sysboxx } from "./sysboxx.ts";
import { setOwn, type Extra } from "./order.ts";
import type { Wiring } from "./wiring.ts";

// ---------- Dateiformat der Rack-Manufaktur, Fassung 1 bis 6 ----------
interface Dev { id?: string; dev: string; x?: number; z?: number; r?: number; gap?: number; on?: string; owned?: boolean }
interface Con { id?: string; k: string; x?: number; y?: number; label?: string; mount?: string }
interface RackItem {
  id?: string; kind: string; he?: number; pos?: number; side?: string; name?: string; depth?: number; dev?: string; devKey?: string; variant?: string; dw?: string; shelf?: string;
  slots?: string[]; labels?: string[]; mounts?: string[]; cons?: Con[]; texts?: { s?: string; x?: number; y?: number; h?: number; font?: string; b?: boolean; al?: string }[]; cells?: string[][]; text?: string;
  div?: number; lines?: number; pitch?: number; offset?: number; stripW?: number; stripH?: number; rows?: { id?: string; k?: string; slots?: string[]; labels?: string[]; mounts?: string[] }[][];
  devs?: Dev[]; devsUnknown?: Dev[]; owned?: boolean; foam?: boolean; cut?: boolean; cutLen?: number; inlay?: string; mics?: (string | null)[]; packs?: (string | null)[]; caps?: (string | null)[]; gearOff?: string[]; micBuy?: number[]; packBuy?: number[]; tray?: { he?: number } | null;
}
interface LibDev { n?: string; he?: number; w?: number; h?: number; d?: number; frac?: number }
export interface RackProject {
  id?: string; v?: number; updated?: string; project?: { name?: string; client?: string; note?: string };
  case: { type?: string; he?: number; depth?: number; rear?: boolean; railRear?: number; lidF?: boolean; lidR?: boolean; free?: boolean; name?: string };
  items: RackItem[]; wires?: ({ id?: string; a?: string; b?: string; cable?: string; len?: number; label?: string } | null)[]; ov?: Record<string, { price?: number | string | null; art?: string | null; shop?: string | null } | null>; acc?: ({ id?: string; n?: string; art?: string; qty?: number; price?: number | null } | null)[]; lib?: { src?: unknown; dev?: Record<string, LibDev> };
}
/** Herkunft einer übernommenen Baugruppe. `at` ist der Stand direkt nach dem Übernehmen, `data` das Projekt in seiner ursprünglichen Form */
export interface Imported { app: "rack-manufaktur"; id: string; updated: string; at: string; /** Fassung der Übernahme, ohne Angabe 1 */ rev?: number; data: unknown }
/** 2: Stecker, Texte und Beschriftungsstreifen kommen mit. 3: Kabel kommen mit. 4: eigene Preise und Kleinmaterial kommen mit. 5: Deckel und Schubladeninhalt */
const REV = 5;

const isProject = (o: unknown): o is RackProject => { const p = o as RackProject; return !!p && typeof p === "object" && Array.isArray(p.items) && !!p.case && typeof p.case === "object" && (p as { format?: string }).format === undefined; };
/** Projekte einer Datei: ein einzelnes Projekt oder das Paket „Alle Projekte“. Leer, wenn die Datei etwas anderes ist */
export function rackProjects(text: string): RackProject[] {
  let o: unknown; try { o = JSON.parse(text); } catch { return []; }
  const pack = o as { kind?: string; projects?: unknown[] } | null;
  return (pack?.kind === "rack-manufaktur-projekte" && Array.isArray(pack.projects) ? pack.projects : [o]).filter(isProject);
}
export const titleOf = (p: RackProject) => String(p.project?.name || p.case.name || "").trim() || "Rack ohne Namen";
/** Kennung eines Projekts. Alte Dateien ohne Kennung zählen nach ihrem Inhalt */
export function keyOf(p: RackProject): string {
  if (p.id) return String(p.id);
  let k = 5381; for (const c of JSON.stringify([p.project, p.case, p.items])) k = ((k * 33) ^ c.charCodeAt(0)) >>> 0; return `ohne-${k.toString(36)}`;
}

/** Schlüssel der Rack-Manufaktur zu Artikeln der Library, bei Steckern samt Ausschnitt */
export interface Key { id: string; name: string; cut?: { t: string; d?: number; w?: number; h?: number }[] }
export const rackKeys = (articles: Article[]) => new Map<string, Key>(articles.flatMap((a) => (a.rackmanufaktur?.key ? [[a.rackmanufaktur.key, { id: a.id, name: a.name, ...(a.cutout?.cut ? { cut: a.cutout.cut } : {}) }]] : [])));

const DRAWER: Record<string, (he: number) => string> = { ah: (he) => `drawer${he}`, ah_2s: () => "dr_ah2s", thon_2s: () => "dr_thon2s", fp_28: (he) => `dr_fp${he}` };
/** Raster der Rackwannen mit festen Plätzen: Felder nebeneinander auf 444,6 mm */
const CELLS: Record<string, number> = { bmd_urs: 6, ma_kit: 2, db_kit: 2, shure_kit: 2 }, INNER = 482.6 - 2 * 16 - 6;
const n = (x: number) => x.toLocaleString("de", { maximumFractionDigits: 2 }), plus = (k: number, one: string, many: string) => (k ? [`${k} ${k === 1 ? one : many}`] : []);
const num = (x: unknown, or: number) => (Number.isFinite(+(x as number)) && x !== null && x !== "" && x !== undefined ? +(x as number) : or);
const filled = (l: unknown[] | undefined) => (l ?? []).filter((t) => typeof t === "string" && t.trim()).length;
const cased = (l: string[] | undefined) => (l ?? []).filter((t) => t && t !== "blank" && t !== "open").length;

/** Macht aus einem Projekt eine Baugruppe. `parts`, `keys` und `cons` (Stecker) kommen aus der Library, `cables` nennt die Namen ihrer Kabel */
export function fromRack(p: RackProject, parts: Map<string, Part>, keys: Map<string, Key>, cons?: Connectors | null, cables?: Wiring["cables"], inlays?: Record<string, { inlay: { mic?: string; pack?: string; gear?: { t: string }[] } }>, sys?: Sysboxx | null): Plan {
  const v = num(p.v, 1), c = p.case, he = Math.max(1, Math.min(60, Math.round(num(c.he, 6)))), depth = Math.max(50, num(c.depth, 450)), notes: string[] = [];
  const doc: Plan = { ...emptyPlan(titleOf(p)), level: "baugruppe", kind: "rack" };
  const use = (part: Part) => { doc.parts[part.id] ??= structuredClone(part); return doc.parts[part.id]; };
  const own = (name: string, make: Make) => use(build({ id: `eigen_${newId()}`, name, layer: "racks" }, make));
  const known = (key: string) => { const k = keys.get(key), part = k && parts.get(k.id); return part ? use(part) : null; };
  const lost = new Set<string>();
  /** Positionen der Stückliste in der Rack-Manufaktur und ihr Artikel in Vision */
  const goods = new Map<string, string>(), mine = (id: string, o: { price?: number | string | null; art?: string | null; shop?: string | null }) => {
    const price = o.price === null || o.price === undefined || o.price === "" ? NaN : +o.price, buy = setOwn(doc.buy, id, { ...(price >= 0 && price < 1e7 ? { price } : {}), ...(o.art ? { no: String(o.art).slice(0, 200) } : {}), ...(o.shop === "Vorhanden" ? { have: true } : o.shop ? { shop: String(o.shop).slice(0, 200) } : {}) }); if (buy) doc.buy = buy;
  };
  const article = (k: string) => { const at = goods.get(k), m = /^(p|c|w|wm|wp)_(.+)$/.exec(k), x = /^sbx_(?:(p)_(.+?)(?:_f)?|(h)_(\d+)_(\d+)|(joint|strip|screw))$/.exec(k); if (x) return keys.get(x[1] ? `sbx-plate:${x[2]}` : x[3] ? `sbx-housing:${x[4]}:${x[5]}` : `sbx-extra:${x[6]}`)?.id; if (at) return at; if (!m) return k === "case" ? housing.id : k === "lidF" || k === "lidR" ? `deckel-${k === "lidF" ? "vorn" : "hinten"}@${bay.he}` : k === "rail_rear" ? k : keys.get(`art:${k}`)?.id; const [, t, id] = m; if (t === "w") { const x = /^(.+)_([\d.]+)$/.exec(id); return x ? `${x[1]}@${+x[2]}` : undefined; } return t === "p" ? keys.get(`panel:${id}`)?.id : t === "c" ? keys.get(`con:${id}`)?.id : id.startsWith("open") ? undefined : id; };
  /** Anschluss-Schlüssel der Rack-Manufaktur ohne die laufende Nummer, und wo er in Vision liegt */
  const ends = new Map<string, { item: Item; port: string }>();

  // Gehäuse
  const type = String(c.type ?? ""), key = keys.get(`case:${type}`), stock = key && parts.get(`${key.id}@${he}`);
  const housing = stock ? use(stock) : own(c.name || (key ? `${key.name}, ${n(he)} HE` : `Eigenes Gehäuse, ${n(he)} HE`), { kind: "gehaeuse", he, w: 550, d: Math.min(3000, depth + 100), pad: 30, use: Math.min(3000, depth), rear: "optional", free: !!c.free });
  if (!stock && key) notes.push(`Das Gehäuse „${key.name}“ gibt es in der Library nicht mit ${n(he)} HE. Es steht als eigenes Gehäuse mit angenommenen Außenmaßen im Rack.`);
  else if (!stock && type !== "custom") notes.push(`Das Gehäuse „${c.name || type}“ kennt die Library nicht. Es steht als eigenes Gehäuse mit angenommenen Außenmaßen im Rack.`);
  const bay = housing.bay!, box: Item = { id: newId(), part: housing.id, pos: [0, Math.round(-extent(housing).min[1] * 100) / 100, 0], rot: [0, 0, 0, 1] };
  const rear = c.rear !== false || p.items.some((i) => i.side === "rear");
  if (c.lidF || c.lidR) box.lids = { ...(c.lidF ? { vorn: true as const } : {}), ...(c.lidR ? { hinten: true as const } : {}) };
  if (bay.rear !== "keine") box.rail = rear ? Math.max(1, num(c.railRear, depth - 25)) : 0;
  doc.items.push(box);

  const put = (part: Part, side: Side, u: number): Item | null => { const at = seat(part, box, doc.parts, side, u); if (!at) { lost.add(part.name); return null; } const i: Item = { id: newId(), part: part.id, ...at }; doc.items.push(i); return i; };
  const size = (d?: LibDev): Vec3 => [num(d?.w, d?.frac ? Math.round(d.frac * 432) : 144), num(d?.h, 41), num(d?.d, 200)];
  /** Stellt ein Gerät auf eine Fläche: Mitte `x` und `z`, Höhe `y`, gerechnet ab dem Ursprung von `base` */
  const stand = (part: Part, base: Item, at: Vec3, turn: number): Item => {
    const q = new Quaternion(...base.rot), r = q.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (turn * Math.PI) / 180)).normalize();
    const i: Item = { id: newId(), part: part.id, pos: new Vector3(...at).applyQuaternion(q).add(new Vector3(...base.pos)).toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3, rot: r.toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Item["rot"] }; doc.items.push(i); return i;
  };
  const device = (id: string) => known(`dev:${id}`) ?? (() => { const d = p.lib?.dev?.[id]; const made = own(d?.n || id, { kind: "kasten", size: size(d) }); missing.add(made.name); return made; })(), missing = new Set<string>();
  /** Als vorhanden gilt ein Artikel nur, wenn alle seine Geräte so markiert sind */
  const have = new Map<string, boolean>(), owned = (id: string, x?: boolean) => { have.set(id, !!x && have.get(id) !== false); };
  /** Geräte einer Wanne oder frei im Gehäuse. `front` und `floor`: Vorderkante und Boden ab dem Ursprung von `base` */
  const load = (list: Dev[], base: Item, inner: number, front: number, floor: number, cells = 0, of?: string) => {
    const all = list.filter((o) => o?.dev).map((o) => ({ o, part: device(String(o.dev)) }));
    const know = (o: Dev, i: Item) => { if (o.id) goods.set(`sdev_${o.id}`, i.part); owned(i.part, o.owned); if (of && o.id) ends.set(`s:${of}:${o.id}`, { item: i, port: "" }); };
    for (const { o, part } of all) {
      const [w, , d] = part.size;
      if (cells) { const cw = INNER / cells, span = Math.max(1, Math.round((w / 432) * cells)); know(o, stand(part, base, [-INNER / 2 + (num(o.x, 0) + span / 2) * cw, floor, front - d / 2], 0)); continue; }
      const a = (num(o.r, 0) * Math.PI) / 180, bw = w * Math.abs(Math.cos(a)) + d * Math.abs(Math.sin(a)), bd = w * Math.abs(Math.sin(a)) + d * Math.abs(Math.cos(a));
      // Höhe: Abstand plus alles, worauf das Gerät steht
      let y = 0; const seen = new Set<Dev>(); for (let k: typeof all[number] | undefined = { o, part }; k && !seen.has(k.o);) { seen.add(k.o); y += num(k.o.gap, 0); const on: string | undefined = k.o.on; k = on ? all.find((x) => x.o.id === on) : undefined; if (k) y += k.part.size[1]; }
      know(o, stand(part, base, [-inner / 2 + num(o.x, 0) + bw / 2, floor + y, front - num(o.z, 0) - bd / 2], num(o.r, 0)));
    }
  };

  /** Stecker mit Seite des Flanschs. Manche gehen nur von vorn */
  const plug = (key: string, label?: string, mount?: string) => { const c = cons?.connectors[key]; return c ? { name: c.art || c.n, label: String(label ?? "").trim().slice(0, 200), behind: mount === "r" && !c.mount, c } : null; };
  const dress = (i: Item | null, face: Face) => { if (i) i.face = face; };

  // Einbauten. Bis Fassung 3 lagen sie lückenlos untereinander, alle vorn
  let next = 0, plugs = 0, texts = 0;
  for (const i of p.items) {
    if (!i || typeof i !== "object") continue;
    const h0 = num(i.he, 1), pos = v < 4 ? next : Math.max(0, num(i.pos, 0)), side: Side = v >= 4 && i.side === "rear" ? "hinten" : "vorn"; next += num(i.he, 0);
    if (i.kind === "gap") continue;
    const at = (part: Part) => put(part, side, bay.he - pos - units(part)!), plain = (name: string) => own(name, { kind: "blende", he: Math.max(0.5, Math.min(20, Math.round(h0 * 2) / 2)), thick: 2, cutouts: [] });
    const cover = (k: string, name: string) => { at(known(`art:${k}`) ?? plain(`${name} ${n(h0)} HE`)); if (i.tray) tray(num(i.tray.he, 1) >= 2 && h0 >= 2 ? "ah_2u" : "ah_1u", [], pos + h0); };
    const tray = (shelf: string, devs: Dev[], end?: number) => {
      const full = known(shelf === "ah_1u" ? "art:tray1" : shelf === "ah_2u" ? "art:tray2" : `shelf:${shelf}`) ?? known("art:tray1"), part = full && i.cut && i.cutLen ? use(shorten(full, num(i.cutLen, 375))) : full; if (!part) { lost.add("Rackwanne"); return; }
      const t = put(part, side, bay.he - (end ?? pos + units(part)!)); if (t) load(devs, t, part.rack?.inner ?? 440, part.size[2] / 2 - face(part), FLOOR, CELLS[shelf], i.id);
    };
    switch (i.kind) {
      case "device": case "custom": {
        const id = i.dev || i.devKey, part = id ? known(`dev:${id}`) : null, name = i.name || (id && p.lib?.dev?.[id]?.n) || id || (i.kind === "custom" ? "Eigenes Element" : "Gerät");
        if (id && !part) missing.add(name);
        const it = at(part ?? own(name, { kind: "kasten", size: [482.6, Math.round((h0 * HE - 0.8) * 10) / 10, Math.max(1, num(i.depth, 250))] })); if (it && i.id) { ends.set(`d:${i.id}`, { item: it, port: "" }); goods.set(`dev_${i.id}`, it.part); goods.set(`cus_${i.id}`, it.part); } if (it) owned(it.part, i.owned); break;
      }
      case "dpanel": { const part = known(`panel:${i.variant && keys.has(`panel:${i.variant}`) ? i.variant : "d12tb"}`) ?? plain("Steckerfeld"), grid = part.model && "holes" in part.model ? gridOf(part.model.holes) : [];
        let left = cased(i.slots); const list = grid.map((_, k): Plug | null => { const key = i.slots?.[k], p = key && key !== "open" ? plug(key, i.labels?.[k], i.mounts ? i.mounts[k] : "r") : null; if (!p || !fitsD(p.c)) return null; if (key !== "blank") left--; return { con: key!, name: p.name, ...(p.label ? { label: p.label } : {}), ...(p.behind ? { mount: "hinten" as const } : {}) }; }), it = at(part);
        if (it && list.some(Boolean)) { dress(it, { plugs: list }); if (i.id) list.forEach((q, k) => { if (q) ends.set(`p:${i.id}:${k}`, { item: it, port: `p:${k}` }); }); } plugs += left; texts += filled(i.labels) - list.filter((q) => q?.label).length; break;
      }
      case "cpanel": {
        const from = new Map<string, string>(), cutouts = (i.cons ?? []).flatMap((o): Cutout[] => {
          if (!o) return []; const p = plug(o.k, o.label, o.mount), base = { id: newId(), x: num(o.x, 0), y: num(o.y, 0) }; if (o.id) from.set(o.id, base.id); if (p) return [{ ...base, label: p.label, ...socket(o.k, p.c), ...(p.behind ? { mount: "hinten" as const } : {}) }];
          plugs++; const known = keys.get(`con:${o.k}`), cut = known?.cut?.find((x) => x.t === "c" || x.t === "r"), hole = { ...base, label: String(o.label || known?.name || "") };
          return [!cut ? { ...hole, type: "d", w: 24, h: 24 } : cut.t === "c" ? { ...hole, type: "rund", w: num(cut.d, 20), h: num(cut.d, 20) } : { ...hole, type: "eckig", w: num(cut.w, 20), h: num(cut.h, 20) }];
        });
        const lines = (i.texts ?? []).flatMap((t): Text[] => (t && String(t.s ?? "").trim() ? [{ id: newId(), s: String(t.s).slice(0, 400), x: num(t.x, 0), y: num(t.y, 0), h: Math.min(40, Math.max(1, num(t.h, 5))), font: t.font && Object.hasOwn(FONTS, t.font) ? t.font : "barlow", ...(t.b ? { b: true as const } : {}), ...(t.al === "l" || t.al === "r" ? { al: t.al } : {}) }] : []));
        const it = at(own(i.name || "Eigenes Steckerfeld", { kind: "blende", he: Math.max(1, Math.min(4, Math.round(h0))), thick: 2, cutouts, ...(lines.length ? { texts: lines } : {}) })); if (it && i.id) for (const [k, id] of from) ends.set(`c:${i.id}:${k}`, { item: it, port: `c:${id}` }); break;
      }
      case "sysboxx": { const part = known(`sbx-housing:${num(i.depth, 80)}:${h0}`) ?? plain("SYSBOXX");
        const it = at(part), rows = it && isSys(doc.parts[it.part]) ? rowsOf(doc.parts[it.part]) : [];
        (i.rows ?? []).forEach((row, r) => { for (const p of row ?? []) {
          const raw = p?.k ? sys?.plates[p.k] : undefined; if (!raw || !it || !rows[r] || used(rows[r]) + raw.be > WIDE) { plugs += cased(p?.slots); if (p?.k) lost.add(raw?.n ?? `SYSBOXX-Blech ${p.k}`); continue; }
          const b = blech(keys.get(`sbx-plate:${p.k}`)?.id ?? p.k!, newId(), raw), can = open(b); rows[r].push(b);
          const set = b.spots.map((_, n): Plug | null => { const k = can.indexOf(n), key = p.slots?.[k]; if (k < 0 || !key || key === "open") return null; const q = plug(key, p.labels?.[k], p.mounts?.[k]); if (!q || !takes(b, n, q.c)) { if (key !== "blank") plugs++; return null; } if (i.id && p.id) ends.set(`x:${i.id}:${p.id}:${k}`, { item: it, port: `x:${b.id}:${n}` }); return { con: key, name: q.name, ...(q.label ? { label: q.label } : {}), ...(q.behind && b.spots[n].t === "d" ? { mount: "hinten" as const } : {}) }; });
          if (set.some(Boolean)) b.plugs = set;
        } });
        if (it && rows.some((r) => r.length)) it.face = { rows }; break;
      }
      case "label": {
        const it = at(known("art:label") ?? plain("Beschriftungsblende")), cells = i.cells?.length ? i.cells : i.text ? [[i.text]] : [], div = Math.max(1, Math.min(48, cells.length)), lines = Math.max(1, Math.min(4, cells.reduce((m, c) => Math.max(m, c?.length ?? 0), 1))); if (!filled(cells.flat())) break;
        if (!it || !it.part || doc.parts[it.part].source === "eigen") { texts += filled(cells.flat()); break; }
        dress(it, { strip: { ...resize({ div, lines, pitch: 1, offset: 0, w: 430, h: 20, cells: cells.map((c) => (c ?? []).map((t) => String(t ?? "").slice(0, 200))) }, div, lines), pitch: Math.min(500, Math.max(1, num(i.pitch, div === 1 ? 430 : pitchOf(div)))), offset: Math.min(300, Math.max(-300, num(i.offset, 0))), w: Math.min(480, Math.max(10, num(i.stripW, 430))), h: Math.min(22, Math.max(3, num(i.stripH, 20))) } }); break;
      }
      case "vent": cover(`vent${String(h0).replace(".", "_")}`, "Lüftungsblende"); break;
      case "blank": cover(`blank${String(h0).replace(".", "_")}`, "Rackblende"); break;
      case "brush": at(known("art:brush") ?? plain("Bürstenblende")); break;
      case "drawer": { const it = at(known(`art:${(DRAWER[i.dw ?? "ah"] ?? DRAWER.ah)(h0)}`) ?? own(`Rackschublade ${n(h0)} HE`, { kind: "kasten", size: [482.6, Math.round((h0 * HE - 0.8) * 10) / 10, 392] }));
        if (!it) break; const part = doc.parts[it.part], I = i.inlay ? inlays?.[i.inlay]?.inlay : undefined, count = (t: string) => I?.gear?.filter((g) => g.t === t).length ?? 0, fill = (l: (string | null)[] | undefined, n: number, or = "") => Array.from({ length: n }, (_, k) => String(l?.[k] ?? or));
        if (i.inlay) { const mics = fill(i.mics, count("handheld"), I?.mic), packs = fill(i.packs, count("bodypack"), I?.pack); it.drawer = { inlay: i.inlay, mics, packs, ...(i.caps?.some(Boolean) ? { caps: i.caps.map((x) => x ?? "") } : {}), ...(i.gearOff?.length ? { off: i.gearOff.map(String) } : {}) }; owned(i.inlay, false); for (const [l, buy] of [[mics, i.micBuy], [packs, i.packBuy]] as const) l.forEach((id, k) => { if (id) owned(id, !buy?.includes(k)); }); }
        else if (i.foam) it.drawer = { foam: true };
        load([...(i.devs ?? []), ...(i.devsUnknown ?? [])], it, part.rack?.inner ?? 401, part.size[2] / 2 - face(part), FLOOR, 0, i.id); break;
      }
      case "tray": tray(h0 >= 2 ? "ah_2u" : "ah_1u", []); break;
      case "shelf": tray(i.shelf ?? "ah_1u", [...(i.devs ?? []), ...(i.devsUnknown ?? [])]); break;
      case "loose": load([...(i.devs ?? []), ...(i.devsUnknown ?? [])], box, INNER, 0, 0); break;
      default: lost.add(i.name || i.kind);
    }
  }

  // Kabel: `d:Element:Seite:Gruppe:Nummer`, `s:Wanne:Gerät:Seite:Gruppe:Nummer`, `p:Element:Loch`, `c:Element:Stecker`
  const end = (k?: string) => { const m = typeof k === "string" ? /^([ds]:.+):([fr]:\d+:\d+)$/.exec(k) : null, e = m ? ends.get(m[1]) : k ? ends.get(k) : undefined; return e && { item: e.item, port: m ? m[2] : e.port }; };
  for (const [id, all] of have) if (all) mine(id, { shop: "Vorhanden" });
  let wires = 0; (p.wires ?? []).forEach((w, k) => {
    const a = end(w?.a), b = end(w?.b); if (!w || !a || !b) { wires++; return; }
    const name = w.cable && cables?.[w.cable]?.n, label = String(w.label ?? "").trim().slice(0, 200);
    (a.item.wires ??= []).push({ id: newId(), nr: k + 1, own: a.port, to: b.item.id, at: b.port, ...(w.cable ? { cable: String(w.cable).slice(0, 80) } : {}), ...(name ? { name } : {}), len: Math.min(1000, Math.max(0.05, num(w.len, 1))), ...(label ? { label } : {}) });
  });

  // Kleinmaterial und eigene Angaben zum Einkauf. Der Schlüssel der Stückliste führt zum Artikel
  const extra = (p.acc ?? []).flatMap((a): Extra[] => { const k = Math.round(num(a?.qty, 0)); if (!a || k < 1) return []; const id = a.id && keys.get(`acc:${a.id}`)?.id, key = id || `frei_${newId()}`; if (a.id) goods.set(`acc_${a.id}`, key); if (!id && (a.art || a.price)) mine(key, { price: a.price, art: a.art }); return [{ id: key, n: Math.min(10000, k), ...(id ? {} : { name: String(a.n || "Kleinmaterial").slice(0, 200) }) }]; });
  if (extra.length) box.extra = extra.slice(0, 200);
  let prices = 0; for (const [k, o] of Object.entries(p.ov ?? {})) { const id = article(k); if (!o || !Object.values(o).some((x) => x !== null && x !== undefined && x !== "")) continue; if (id) mine(id, o); else prices++; }
  if (missing.size) notes.push(`Die Library kennt ${missing.size === 1 ? "dieses Gerät" : "diese Geräte"} nicht, ${missing.size === 1 ? "es steht" : "sie stehen"} als einfacher Kasten im Rack: ${[...missing].join(", ")}.`);
  if (lost.size) notes.push(`Ohne passenden Platz, deshalb nicht eingebaut: ${[...lost].join(", ")}.`);
  const later = [...plus(plugs, "Stecker", "Stecker"), ...plus(texts, "Beschriftung", "Beschriftungen"), ...plus(wires, "Kabel", "Kabel"), ...plus(prices, "eigener Preis", "eigene Preise")];
  if (later.length) notes.push(`Aus der Rack-Manufaktur gespeichert, aber in Vision noch nicht dargestellt: ${later.join(", ")}.`);
  if (p.project?.client?.trim()) notes.push(`Kunde aus der Rack-Manufaktur: ${p.project.client.trim()}`);
  if (p.project?.note?.trim()) notes.push(`Notiz aus der Rack-Manufaktur: ${p.project.note.trim()}`);
  if (notes.length) doc.notes = notes;
  // Vom Library-Auszug des Projekts bleiben nur die verwendeten Geräte, alles andere steht in der Library selbst
  const { lib, ...rest } = p; doc.imported = { app: "rack-manufaktur", id: keyOf(p), updated: String(p.updated ?? ""), at: doc.updated, ...(cons ? { rev: REV } : {}), data: structuredClone({ ...rest, ...(lib?.dev ? { lib: { dev: lib.dev } } : {}) }) };
  return doc;
}

export type State = "neu" | "da" | "neuer" | "mehr" | "beides";
/** Was mit einem Projekt zu tun ist. `neuer`: Die Datei ist neuer und das Rack in Vision unverändert. `beides`: beide Seiten sind geändert */
export function stateOf(p: RackProject, docs: Plan[]): { state: State; doc?: Plan } {
  const id = keyOf(p), mine = docs.filter((d) => d.imported?.id === id).sort((a, b) => b.imported!.updated.localeCompare(a.imported!.updated)), doc = mine[0]; if (!doc) return { state: "neu" };
  const same = doc.updated === doc.imported!.at;
  // Früher ohne Stecker und Texte ohne Kabel oder ohne eigene Preise übernommen und seitdem nicht geändert: noch einmal übernehmen
  const rev = doc.imported!.rev ?? 1, less = rev < 2 || (rev < 3 && !!p.wires?.length) || (rev < 4 && (!!Object.keys(p.ov ?? {}).length || !!p.acc?.some((a) => (a?.qty ?? 0) > 0))) || (rev < 5 && (!!p.project?.client?.trim() || !!p.case.lidF || !!p.case.lidR || p.items.some((i) => !!(i?.cut && i.cutLen) || (i?.kind === "sysboxx" && !!i.rows?.flat().length) || (i?.kind === "drawer" && (i.foam || i.inlay || i.devs?.length || i.devsUnknown?.length)))));
  if (String(p.updated ?? "") <= doc.imported!.updated) return { state: same && less ? "mehr" : "da", doc };
  return { state: same ? "neuer" : "beides", doc };
}
/** Hintere Schiene in Worten, für die Liste */
export const caseText = (d: Plan) => { const c = d.items[0], b = d.parts[c.part].bay!; return `${d.parts[c.part].name}${railOf(c, b) === null ? "" : ", mit hinterer Schiene"}`; };

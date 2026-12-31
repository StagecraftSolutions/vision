// Bauanleitung eines Racks: Arbeitsschritte in der Reihenfolge, in der gebaut wird. Alles kommt aus dem Rack selbst, nichts wird gespeichert.
import { Quaternion, Vector3 } from "three";
import { bounds } from "./build.ts";
import { holesOf } from "./make.ts";
import { filler, goodsIn, isSys, rowsOf } from "./sysboxx.ts";
import { footprint, gridOf, type Connectors, type Plug } from "./panel.ts";
import type { Item, Part, Plan } from "./plan.ts";
import { m as metres, endName, pinout, wireName, type Row } from "./wiring.ts";
import { cases, isCut, loose, number, onTray, railOf, rackProblems, slots, type Slot } from "./rack.ts";

export interface Step { title: string; text?: string; list?: string[]; /** erfordert Bohren, Löten oder eine Fachkraft */ care?: true }
export interface Phase { name: string; steps: Step[] }
export interface Guide { facts: string[]; problems: string[]; phases: Phase[] }

const n = (x: number, d = 1) => x.toLocaleString("de", { maximumFractionDigits: d });
const TERM: Record<string, string> = { solder: "Löten", screw: "Schrauben", faston: "Flachstecker (Faston)", stud: "Gewindebolzen mit Kabelschuh", spring: "Federklemme" };
/** Stecker, die Netzspannung führen */
const MAINS = /^(true1|pcon|schuko|iec|cee|powerlock|cpot)/;
/** Hier steht nur, was aus dem Rack folgt. `cables` sind die Kabel mit ihren Anschlüssen (wiring.ts) */
export function guide(plan: Plan, items: Item[], cons?: Connectors | null, cables: Row[] = [], nameOf: (article: string) => string = (id) => id): Guide | null {
  const parts = plan.parts, c = cases(items, parts)[0]; if (!c) return null;
  const box = parts[c.part], b = box.bay!, rail = railOf(c, b), all = slots(c, items, parts), up = [...all].sort((x, y) => x.u - y.u || (x.side === y.side ? 0 : x.side === "vorn" ? -1 : 1));
  const span = (s: Slot) => { const at = number(s, b.he); return `HE ${n(at, 2)}${s.he > 1 ? ` bis ${n(at + s.he - 1, 2)}` : ""}, ${s.side}`; }, mark = (l?: string) => (l ? ` „${l}“` : "");
  const con = (k?: string) => (k ? cons?.connectors[k] : undefined), real = (k?: string) => !!k && con(k)?.type !== "blank" && con(k)?.type !== "open" && k !== "blank";
  const panels: Step[] = [], signs: Step[] = [], mains: string[] = [];

  /** Anschlussart der Rückseiten und Netzstecker einer Blende */
  const wire = (where: string, plugs: { con?: string; name?: string; label?: string }[]) => {
    const by = new Map<string, string[]>(); for (const p of plugs) { if (!real(p.con)) continue; const k = con(p.con), term = k?.sides?.rear?.term, kind = !k ? "Anschlussart offen" : term ? TERM[term] ?? term : "Stecken", text = `${k?.s ?? p.name}${mark(p.label)}`; by.set(kind, [...(by.get(kind) ?? []), text]); if (k && MAINS.test(k.type)) mains.push(`${where}: ${text}`); }
    if (by.size) panels.push({ title: `Rückseiten anschließen, ${where}`, text: "Belegung vorher mit den Geräten abgleichen.", list: [...by].map(([k, l]) => `${k}: ${l.join(", ")}`), ...(["Löten", "Schrauben", "Flachstecker (Faston)", "Gewindebolzen mit Kabelschuh"].some((k) => by.has(k)) ? { care: true as const } : {}) });
  };
  const flange = (total: number, behind: number[]) => (!behind.length ? "Alle Stecker von vorn einsetzen, Flansch vorn auf der Blende." : behind.length === total ? "Alle Stecker von hinten einsetzen, Flansch hinter der Blende." : `Von hinten einsetzen: Nummer ${behind.join(", ")}. Alle anderen von vorn.`);
  for (const s of up) {
    const name = `${s.part.name} (${span(s)})`, m = s.part.make;
    if (m?.kind === "blende" && (m.cutouts.length || m.texts?.length)) {
      const cuts = [...m.cutouts].sort((x, y) => x.x - y.x || x.y - y.y), holes = new Map<string, number>();
      for (const o of cuts) for (const q of holesOf(o)) { const k = q.t === "r" ? `${n(q.w!)} × ${n(q.h!)} mm eckig` : `Ø ${n(q.d!)} mm`; holes.set(k, (holes.get(k) ?? 0) + 1); }
      if (cuts.length) panels.push({ title: `Blende bohren, ${name}`, care: true, text: `Mit der Bohrschablone (PDF in Originalgröße oder DXF, in der 2D-Ansicht der Blende) anreißen, bohren oder stanzen, entgraten. Zusammen ${[...holes].map(([k, x]) => `${x} × ${k}`).join(", ")}.`, list: cuts.map((o, i) => `${i + 1}: ${o.name ?? "Ausschnitt"}${mark(o.label)}, x ${n(o.x, 2)} mm, y ${n(o.y, 2)} mm`) });
      const set = cuts.map((o, i) => ({ o, i: i + 1 })).filter(({ o }) => o.con); if (set.length) panels.push({ title: `Stecker einsetzen, ${name}`, text: flange(set.length, set.filter(({ o }) => o.mount === "hinten").map(({ i }) => i)) });
      if (m.texts?.length) signs.push({ title: `Texte gravieren oder drucken, ${name}`, text: "Die Umrisse stehen in der DXF-Datei „Gravur“ in der 2D-Ansicht der Blende.", list: m.texts.map((t) => t.s.replace(/\s*\n\s*/g, " / ")) });
      wire(name, cuts);
    }
    if (s.part.model && "holes" in s.part.model && s.item.face?.plugs?.some(Boolean)) {
      const count = gridOf(s.part.model.holes).length, plugs = Array.from({ length: count }, (_, i): Plug | null => s.item.face!.plugs![i] ?? null), set = plugs.flatMap((p, i) => (p ? [{ p, i: i + 1 }] : [])), open = plugs.flatMap((p, i) => (p ? [] : [i + 1]));
      const drill = set.flatMap(({ p, i }) => { const f = footprint(con(p.con)), big = Math.max(0, ...f.cut.filter((q) => q.t === "c").map((q) => q.d ?? 0)); return con(p.con)?.fp && big > 24 ? [`Loch ${i} auf Ø ${n(big)} mm`] : con(p.con)?.fit === "fp" ? [`Blindplatte in Loch ${i} mittig Ø ${n(big)} mm`] : []; });
      panels.push({ title: `Steckerfeld bestücken, ${name}`, ...(drill.length ? { care: true as const } : {}), text: [drill.length ? `Vorher bohren: ${drill.join(", ")}.` : "", flange(set.length, set.filter(({ p }) => p.mount === "hinten").map(({ i }) => i)), open.length ? `Ohne Stecker: Loch ${open.join(", ")}.` : ""].filter(Boolean).join(" "), list: set.map(({ p, i }) => `Loch ${i}: ${p.name}${mark(p.label)}`) });
      wire(name, plugs.flatMap((p) => p ?? []));
    }
    if (isSys(s.part)) {
      const rows = rowsOf(s.part, s.item.face), list = rows.flatMap((row, r) => [...row.map((b) => ({ r, name: b.name })), ...filler(row).map((g) => ({ r, name: `Leerblech ${g.be} BE` }))]).map((x) => `Reihe ${x.r + 1}: ${x.name}`), g = goodsIn(rows);
      const set = rows.flatMap((row, r) => row.flatMap((b) => (b.plugs ?? []).flatMap((q, k) => (q ? [{ ...q, text: `Reihe ${r + 1}, ${b.name}, Loch ${k + 1}: ${q.name}${mark(q.label)}` }] : []))));
      if (set.length) panels.push({ title: `Bleche bestücken, ${name}`, text: "Stecker vor dem Einbau in die Bleche setzen.", list: set.map((q) => `${q.text}${q.mount === "hinten" ? ", von hinten" : ""}`) });
      panels.push({ title: `SYSBOXX aufbauen, ${name}`, text: `Gehäuse montieren${g.joints ? `, ${g.joints} ${g.joints === 1 ? "Verbindungsprofil" : "Verbindungsprofile"} mit je zwei Gewindestreifen einsetzen` : ""}, Erdung anschließen. Bleche von links nach rechts mit ${g.screws} Senkschrauben M2,5 × 10 befestigen.`, list }); wire(name, set);
    }
    const strip = s.item.face?.strip; if (strip) signs.push({ title: `Beschriftungsstreifen, ${name}`, text: `${strip.div} Felder im Abstand von ${n(strip.pitch, 2)} mm${strip.offset ? `, um ${n(strip.offset, 2)} mm versetzt` : ""}. Streifen ${n(strip.w)} × ${n(strip.h)} mm.`, list: strip.cells.flatMap((l, i) => (l.some((t) => t.trim()) ? [`${i + 1}: ${l.filter((t) => t.trim()).join(" / ")}`] : [])) });
  }

  // Lage der Geräte auf Wannen: Abstand von links, von der Vorderseite der Wanne aus gesehen
  const trays = up.flatMap((s): Step[] => {
    const on = items.filter((i) => onTray(i, s.item, parts)); if (!on.length) return [];
    const back = new Quaternion(...s.item.rot).invert(), at = (i: Item) => { const pos = new Vector3(...i.pos).sub(new Vector3(...s.item.pos)).applyQuaternion(back), r = back.clone().multiply(new Quaternion(...i.rot)).normalize(); return bounds([{ ...i, pos: pos.toArray() as Item["pos"], rot: r.toArray() as Item["rot"] }], parts); };
    const inner = (s.part.rack?.inner ?? 440) / 2, list = on.map((i) => ({ i, box: at(i) })).sort((x, y) => x.box.min.x - y.box.min.x);
    return [{ title: `Geräte ${s.part.rack?.role === "schublade" ? "in" : "auf"} „${s.part.name}“ (${span(s)})`, text: "Abstand gemessen ab der linken Innenkante, von vorn gesehen. Gegen Verrutschen sichern.", list: list.map(({ i, box }) => `${parts[i.part].name}: ${n(Math.max(0, box.min.x + inner))} mm von links`) }];
  });
  for (const s of up) if (isCut(s.part)) trays.unshift({ title: `Rackwanne kürzen (${span(s)})`, care: true, text: `Auf ${s.part.size[2]} mm Tiefe kürzen: Schnittlinie anreißen, mit dem Winkelschleifer trennen, Kante entgraten und mit Lack oder Zinkspray schützen.` });
  for (const s of up) {
    const d = s.item.drawer; if (d?.inlay) { const has = ([["handheld", d.mics], ["bodypack", d.packs]] as const).flatMap(([t, l]) => (d.off?.includes(t) ? [] : (l ?? []).filter(Boolean))), count = new Map<string, number>(); for (const id of has) count.set(id, (count.get(id) ?? 0) + 1); trays.push({ title: `Einlage in „${s.part.name}“ (${span(s)})`, text: `„${nameOf(d.inlay)}“ einlegen${count.size ? " und bestücken" : ""}.`, ...(count.size ? { list: [...count].map(([id, k]) => `${k} × ${nameOf(id)}`) } : {}) }); }
    else if (d?.foam) trays.push({ title: `Schaumstoff in „${s.part.name}“ (${span(s)})`, text: "Einlage zuschneiden, Raster nach den Geräten herauslösen und einlegen." });
  }
  const floor = items.filter((i) => loose(i, c, parts) && !all.some((s) => onTray(i, s.item, parts))); if (floor.length) trays.push({ title: "Lose im Gehäuse", text: "Diese Geräte stehen auf keiner Wanne und brauchen eine eigene Befestigung.", list: floor.map((i) => parts[i.part].name) });

  const body: Step[] = [{ title: `${box.name} vorbereiten`, text: [rail === null ? "Ohne hintere Schiene." : `Hintere Schiene${b.rear === "optional" ? " einbauen und" : ""} auf ${n(rail)} mm ab der vorderen Schiene einstellen.`, b.free ? "Die Schienen sind stufenlos: Einbauteile nach der Ansicht ausrichten, Gleitmuttern bereitlegen." : "Käfigmuttern an den Höhen der Einbauteile setzen, je nach Schiene.", b.dolly ? "Zum Schluss auf das Rollenbrett stellen und die Bremsen feststellen." : ""].filter(Boolean).join(" ") }];
  const mount = (side: Slot["side"]): Step[] => { const l = up.filter((s) => s.side === side); return l.length ? [{ title: side === "vorn" ? "Vorn einbauen" : "Hinten einbauen", text: `Von unten nach oben.${side === "hinten" ? " Die Front zeigt nach hinten." : ""}`, list: l.map((s) => `${span(s).replace(`, ${side}`, "")}: ${s.part.name}${s.part.weightKg ? `, ${n(s.part.weightKg)} kg` : ""}`) }] : []; };
  // Kabel: erst anfertigen, dann in der Reihenfolge der Nummern verlegen
  const title = (r: Row) => `Kabel ${r.wire.nr}${mark(r.wire.label)}`, own = cables.filter((r) => !r.wire.cable && r.a && r.b), lost = cables.filter((r) => !r.a || !r.b || r.check?.fit === "bad"), runs: Step[] = [];
  if (own.length) runs.push({ title: "Kabel konfektionieren", care: true, text: "Übliche Belegung, vor dem Anschließen mit den Unterlagen der Geräte abgleichen. Netzleitungen nur durch eine Elektrofachkraft.", list: own.map((r) => `${title(r)}: ${r.wire.name ?? "Leitung"}, ${metres(r.wire.len)}${r.plugs.length ? `, mit ${r.plugs.join(" und ")}` : ""}${pinout(r).length ? `. ${pinout(r).join(". ")}` : ""}`) });
  if (cables.length) runs.push({ title: "Kabel verlegen und beschriften", text: "Beide Enden mit der Nummer beschriften. Netz- und Signalkabel an getrennten Seiten führen, Kabel zugentlasten.", list: cables.map((r) => `${title(r)}: ${endName(r.a)}, bis ${endName(r.b)}. ${wireName(r.wire)}, ${metres(r.wire.len)}`) });

  const heavy = up.filter((s) => (s.part.weightKg ?? 0) >= 10 && s.u >= b.he / 2);
  const check: Step[] = [
    ...(mains.length ? [{ title: "Elektrische Prüfung durch eine Elektrofachkraft", care: true as const, text: "Vor der ersten Inbetriebnahme prüfen und dokumentieren lassen: Schutzleiter, Isolation, Polarität oder Drehfeld, Zugentlastung.", list: mains }] : []),
    ...(b.lids && (c.lids?.vorn || c.lids?.hinten) ? [{ title: "Deckel aufsetzen", text: `Deckel ${[c.lids.vorn && "vorn", c.lids.hinten && "hinten"].filter(Boolean).join(" und ")} aufsetzen. Vorher prüfen, dass nichts übersteht.` }] : []),
    { title: "Mechanik und Funktion", text: `Alle Schrauben nachziehen, Kabel zugentlastet und nicht gequetscht, Lüftungsöffnungen frei, Verbindungen durchmessen.${heavy.length ? ` Schwere Geräte sitzen in der oberen Hälfte: ${heavy.map((s) => s.part.name).join(", ")}. Standfestigkeit prüfen.` : ""}` }];

  const inside = items.filter((i) => i.id !== c.id), kg = [box, ...inside.map((i) => parts[i.part])], open = kg.filter((p: Part) => !p.weightKg).length, sum = kg.reduce((x, p) => x + (p.weightKg ?? 0), 0);
  return {
    facts: [`${n(b.he)} HE, ${box.size.map((x) => n(x, 0)).join(" × ")} mm außen`, `Nutzbare Tiefe ${n(b.use)} mm${rail === null ? "" : `, hintere Schiene bei ${n(rail)} mm`}`, sum ? `Gewicht ${n(sum)} kg${open ? `, ohne ${open} Teile ohne Gewichtsangabe` : ""}` : "Gewicht nicht angegeben"],
    problems: [...rackProblems(c, items, parts).map((p) => p.text), ...lost.map((r) => `${title(r)}: ${r.check?.text ?? "Ein Anschluss fehlt"}.`)],
    phases: [{ name: "Blenden vorbereiten", steps: panels }, { name: "Gehäuse vorbereiten", steps: body }, { name: "Wannen und Schubladen bestücken", steps: trays }, { name: "Einbauen", steps: [...mount("vorn"), ...mount("hinten")] }, { name: "Verkabeln", steps: runs }, { name: "Beschriften", steps: signs }, { name: "Prüfen", steps: check }].filter((p) => p.steps.length),
  };
}

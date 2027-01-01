// Lampen der Library als GDTF-Datei (DIN SPEC 15800): eigenes Modell, Lichtdaten, Räder und DMX-Modi. docs/gdtf.md
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import type { DmxChannel, DmxFn, DmxMode } from "./dmx.ts";
import { motifs, optics, wheelOf } from "./light.ts";
import { bounds, DOWN, move, primitive, UP, writeGLB, type Mat, type Tris } from "./mesh.ts";
import { dropOf, plain, specOf, toCie, uuidOf } from "./mvr.ts";
import type { Part, Vec3 } from "./plan.ts";
import { el } from "./xml.ts";

/** Netze der Lampe in den Achsen von Vision, mm. `yoke` und `head` bewegen sich mit Pan und Tilt. `down`: der Kopf ist nach unten gezeichnet, sonst waagerecht nach vorn */
export interface Bodies { base: Tris[]; yoke: Tris[]; head: Tris[]; down: boolean; /** nur ohne `rig`: Drehpunkt des Kopfs, Abstand und Radius der Linse */ at?: { tilt: Vec3; out: number; r: number } }
const DEC = (x: number) => String(+x.toFixed(6) || 0), place = ([x, y, z]: Vec3) => `{1,0,0,${DEC(x)}}{0,1,0,${DEC(y)}}{0,0,1,${DEC(z)}}{0,0,0,1}`;
/** Aus Vision (mm, y oben) nach GDTF (m, z oben) */
const TO: Mat = UP.map((x) => x / 1000), zup = ([x, y, z]: Vec3): Vec3 => [x / 1000, -z / 1000, y / 1000];
/** Gruppe der Norm und lesbarer Name je Eigenschaft */
const FEATURE: [RegExp, string, string][] = [[/^Dimmer/, "Dimmer", "Dimmer"], [/^(Pan|Tilt|Position|XYZ)/, "Position", "PanTilt"], [/^Gobo/, "Gobo", "Gobo"], [/^Color(Add|Sub|RGB)_/, "Color", "RGB"], [/^(CIE|HSB)/, "Color", "CIE"], [/^(Color|CT[OCB]|Tint)/, "Color", "Color"], [/^(Zoom|Focus)/, "Focus", "Focus"], [/^(Blade|Shaper)/, "Shapers", "Shapers"], [/^(Shutter|Strobe|Prism|Frost|Iris|Effects)/, "Beam", "Beam"]];
const featureOf = (a: string) => FEATURE.find(([re]) => re.test(a)) ?? [/./, "Control", "Control"] as const;
const UNIT: [RegExp, string][] = [[/^(Pan|Tilt|Zoom|Gobo\dPos|Prism\dPos|HSB_Hue)$/, "Angle"], [/^(PanRotate|TiltRotate|Gobo\dPosRotate|Prism\dPosRotate|Gobo\dWheelSpin|Color\dWheelSpin)$/, "AngularSpeed"], [/^Shutter\dStrobe/, "Frequency"], [/^CT[OCB]$/, "Temperature"], [/^Color(Add|Sub|RGB)_/, "ColorComponent"], [/^Dimmer$/, "LuminousIntensity"]];
const clean = plain;
const AXES = new Set(["drehung", "neigung"]);

/** `images`: PNG je Gobo der Library, Schlüssel ist sein Name. `named`: Modi, die im Plan stehen, zu denen aber keine Belegung bekannt ist */
export function writeGdtf(p: Part, modes: DmxMode[], body: Bodies, images: Map<string, Uint8Array> = new Map(), named: { name: string; n: number }[] = []): Uint8Array {
  const o = optics(p), drop = dropOf(p), [maker, ...rest] = specOf(p.name).replace(/\.gdtf$/, "").split("@"), name = rest.join(" ") || maker, files: Record<string, Uint8Array> = {}, used = new Set<string>(), wheels: string[] = [], slots = new Map<string, number>();
  const at = ([x, y, z]: Vec3): Vec3 => [x, y + drop, z], pan = at(p.rig?.pan.origin ?? [0, -drop, 0]), tilt = at(p.rig?.tilt.origin ?? body.at?.tilt ?? [0, -drop - Math.min(200, p.size[1] / 2), 0]);
  pan[1] = Math.min(0, pan[1]);
  // ---------- Modelle: je Teil eine GLB-Datei um seinen Drehpunkt, Kopf nach unten wie in der Norm
  const models: string[] = [], model = (key: string, list: Tris[], origin: Vec3, turn: boolean): string | undefined => {
    const [ox, oy, oz] = origin, d = drop, m: Mat = turn ? [1, 0, 0, -ox, 0, 0, -1, oz, 0, 1, 0, d - oy] : [1, 0, 0, -ox, 0, 1, 0, d - oy, 0, 0, 1, -oz], tris = list.filter((t) => t.pos.length).map((t) => ({ ...t, pos: move(TO, move(m, t.pos)) })); if (!tris.length) return;
    const [lo, hi] = bounds(tris), dim = hi.map((x, k) => Math.max(0.001, x - lo[k])); files[`models/gltf/${key}.glb`] = writeGLB([{ name: key, tris: tris.map((t) => ({ ...t, pos: move(DOWN, t.pos) })) }], [0.1, 0.105, 0.115]);
    models.push(el("Model", { Name: key, Length: DEC(dim[0]), Width: DEC(dim[1]), Height: DEC(dim[2]), PrimitiveType: "Undefined", File: key })); return key;
  };
  // Liegt ein Netz neben seinem Drehpunkt, bleibt es dort: GDTF streckt Modelle um ihren Ursprung, die Maße stimmen schon
  const base = model("Base", body.base.length || body.yoke.length || body.head.length ? body.base : boxes(p, drop), [0, 0, 0], false), yoke = model("Yoke", body.yoke, pan, false), head = model("Head", body.head, tilt, !body.down);
  // ---------- Räder
  const wheel = (key: string, list: { name: string; color?: string; file?: string }[]) => { wheels.push(el("Wheel", { Name: key }, ...[{ name: "Offen", color: "#ffffff" } as (typeof list)[0], ...list].map((s) => el("Slot", { Name: clean(s.name) || "Platz", Color: toCie(s.color ?? "#ffffff"), ...(s.file ? { MediaFileName: s.file } : {}) })))); slots.set(key, list.length + 1); };
  if (o?.wheel) wheel("Farbrad", wheelOf(o).map(([n, c]) => ({ name: n, color: c })));
  for (const k of [0, 1] as const) if (k ? o?.statics : o?.gobos) wheel(`Goborad ${k + 1}`, motifs(o!, k).map(([n]) => { const png = images.get(n), file = `gobo${k + 1}_${n.normalize("NFKD").replace(/[^a-z0-9]+/gi, "").toLowerCase()}`; if (png) files[`wheels/${file}.png`] = png; return { name: n, ...(png ? { file } : {}) }; }));
  const wheelFor = (a: string) => { const k = /^Color1/.test(a) ? "Farbrad" : /^Gobo1(?!Pos)/.test(a) ? "Goborad 1" : /^Gobo2(?!Pos)/.test(a) ? "Goborad 2" : ""; return slots.has(k) ? k : undefined; };
  // ---------- DMX
  const cells = new Set<string>(), sheet = (m: DmxMode): string => {
    const names = new Set<string>(), make = (c: DmxChannel): string => {
      const fns: DmxFn[] = c.functions?.length ? c.functions : [{ attr: c.attr.split(",")[0].trim(), from: 0, to: 255 }], attr = fns[0].attr, size = c.at.length, top = (v: number, end = false) => `${end ? (v + 1) * 256 ** (size - 1) - 1 : v * 256 ** (size - 1)}/${size}`;
      let geo = c.part && !AXES.has(c.part) ? clean(`Zelle ${c.part}`) : /^Pan/.test(attr) ? "Yoke" : /^Tilt/.test(attr) ? "Head" : p.beam && !/^(Control|.*MSpeed|Function)/.test(attr) ? "Beam" : "Base"; if (/^Zelle/.test(geo)) cells.add(geo);
      for (let k = 2; names.has(`${geo}_${attr}`); k++) { geo = `Zusatz ${k}`; if (!names.has(`${geo}_${attr}`)) cells.add(geo); } names.add(`${geo}_${attr}`);
      // Lücken bekommen eine Funktion ohne Wirkung, denn in GDTF reicht jede bis zur nächsten
      const full: DmxFn[] = []; let next = 0; for (const f of [...fns].sort((a, b) => a.from - b.from)) { if (f.from > next) full.push({ attr: "NoFeature", from: next, to: f.from - 1 }); full.push(f); next = Math.max(next, f.to + 1); } if (next < 256) full.push({ attr: "NoFeature", from: next, to: 255 });
      const count = new Map<string, number>(), title = full.map((f) => { const n = (count.get(f.attr) ?? 0) + 1; count.set(f.attr, n); return clean(f.name ?? "") ? `${clean(f.name!)} ${n}` : `${f.attr} ${n}`; }), first = c.default ?? 0, init = Math.max(0, full.findIndex((f) => first >= f.from && first <= f.to));
      const body = full.map((f, k) => {
        used.add(f.attr); const w = wheelFor(f.attr), turn = /^Tilt$/.test(f.attr) ? -1 : 1, [a, b] = f.phys ? f.phys.map((x) => x * turn) : /^Shutter1$/.test(f.attr) ? (/^(zu\b|geschlossen)/i.test(f.name ?? "") ? [0, 0] : [1, 1]) : [0, 1];
        return el("ChannelFunction", { Name: title[k], Attribute: f.attr, OriginalAttribute: f.name ?? "", DMXFrom: top(f.from), Default: top(k === init ? first : f.from), PhysicalFrom: DEC(a), PhysicalTo: DEC(b), RealFade: 0, ...(w ? { Wheel: w } : {}) },
          ...(f.sets?.length ? f.sets : [{ name: f.name ?? "", from: f.from, slot: undefined as number | undefined }]).map((s) => el("ChannelSet", { Name: clean(s.name), DMXFrom: top(s.from), ...(w && s.slot && s.slot <= slots.get(w)! ? { WheelSlotIndex: s.slot } : {}) })));
      });
      return el("DMXChannel", { DMXBreak: c.break ?? 1, Offset: c.at.join(","), InitialFunction: `${geo}_${attr}.${attr}.${title[init]}`, Highlight: "None", Geometry: geo }, el("LogicalChannel", { Attribute: attr, Snap: /^(Color1|Gobo\d|Shutter|Control|Prism\d)/.test(attr) ? "Yes" : "No", Master: attr === "Dimmer" ? "Grand" : "None", MibFade: 0, DMXChangeTimeLimit: 0 }, ...body));
    };
    return el("DMXMode", { Name: clean(m.name) || "Standard", Description: "", Geometry: "Base" }, el("DMXChannels", {}, ...m.channels.filter((c) => c.at.length).map(make)), "<Relations/>", "<FTMacros/>");
  };
  const empty = (n: string, size: number): DmxMode => ({ name: n, n: size, channels: Array.from({ length: Math.max(1, Math.min(512, size)) }, (_, k) => ({ at: [k + 1], attr: size > 1 ? `Control${k + 1}` : "Dimmer" })) }), list = [...modes.filter((m) => m.channels.length)];
  for (const m of [...modes, ...named]) if (!list.some((x) => x.name === m.name)) list.push(empty(m.name, m.n)); if (!list.length) list.push(empty("Default", 1));
  const dmx = list.map(sheet);
  // ---------- Geometrie
  const inner: string[] = [...cells].map((c) => el("Geometry", { Name: c, Position: place([0, 0, 0]) })), lens = p.rig ? p.rig.lens.origin : ([0, -drop, 0] as Vec3), out = p.rig ? lens[2] - p.rig.tilt.origin[2] : body.at?.out ?? 0, side = p.rig ? lens[1] - p.rig.tilt.origin[1] : 0;
  if (o) inner.unshift(el("Beam", { Name: "Beam", Position: place([0, -side / 1000, -out / 1000]), LampType: o.tungsten ? "Tungsten" : "LED", PowerConsumption: DEC(0), LuminousFlux: DEC(typeof o.lm === "number" ? o.lm : o.lm[1]), ColorTemperature: DEC(o.kelvin ?? (o.tungsten ? 3200 : 6500)), BeamAngle: DEC((o.zoom[0] + o.zoom[1]) / 2), FieldAngle: DEC(Math.min(179, ((o.zoom[0] + o.zoom[1]) / 2) * 1.2)), BeamRadius: DEC((p.rig?.lens.r ?? body.at?.r ?? 60) / 1000), BeamType: o.edge === "hart" ? "Spot" : "Wash", ColorRenderingIndex: 100 }));
  const step = (a: Vec3, b: Vec3) => place(zup(b.map((x, k) => x - a[k]) as Vec3)), geometry = el("Geometry", { Name: "Base", Model: base, Position: place([0, 0, 0]) }, ...(p.beam ? [el("Axis", { Name: "Yoke", Model: yoke, Position: step([0, 0, 0], pan) }, el("Axis", { Name: "Head", Model: head, Position: step(pan, tilt) }, ...inner))] : inner));
  // ---------- Eigenschaften
  const attrs = [...used].sort(), groups = new Map<string, Set<string>>(); for (const a of attrs) { const [, g, f] = featureOf(a); (groups.get(g) ?? groups.set(g, new Set()).get(g)!).add(f); }
  const ACT: [RegExp, string][] = [[/^(Pan|Tilt)$/, "PanTilt"], [/^Color(Add|RGB)_/, "ColorRGB"], [/^ColorSub_/, "ColorRGB"], [/^Gobo1/, "Gobo1"], [/^Gobo2/, "Gobo2"], [/^Prism/, "Prism"]], act = (a: string) => ACT.find(([re]) => re.test(a))?.[1];
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${el("GDTF", { DataVersion: "1.2" }, el("FixtureType", { Name: name, ShortName: name.slice(0, 24), LongName: p.name, Manufacturer: maker, Description: `StageCraft Vision: ${p.id}`, FixtureTypeID: uuidOf(`gdtf ${p.id}`).toUpperCase(), Thumbnail: "", ThumbnailOffsetX: 0, ThumbnailOffsetY: 0, RefFT: "", CanHaveChildren: "No" },
    el("AttributeDefinitions", {}, el("ActivationGroups", {}, ...[...new Set(attrs.flatMap((a) => act(a) ?? []))].map((n) => el("ActivationGroup", { Name: n }))), el("FeatureGroups", {}, ...[...groups].map(([g, f]) => el("FeatureGroup", { Name: g, Pretty: g }, ...[...f].map((x) => el("Feature", { Name: x }))))), el("Attributes", {}, ...attrs.map((a) => { const [, g, f] = featureOf(a); return el("Attribute", { Name: a, Pretty: a.replace(/_/g, " "), ActivationGroup: act(a), Feature: `${g}.${f}`, PhysicalUnit: UNIT.find(([re]) => re.test(a))?.[1] ?? "None" }); }))),
    el("Wheels", {}, ...wheels), el("PhysicalDescriptions", {}, "<Emitters/><Filters/>", '<ColorSpace Mode="sRGB"/>', "<AdditionalColorSpaces/><Gamuts/><DMXProfiles/><CRIs/><Connectors/>", el("Properties", {}, p.weightKg ? el("Weight", { Value: DEC(p.weightKg) }) : undefined)), el("Models", {}, ...models), el("Geometries", {}, geometry), el("DMXModes", {}, ...dmx), "<Revisions/>", "<FTPresets/>", "<Protocols/>"))}\n`;
  return zipSync({ "description.xml": strToU8(xml), ...files });
}
/** Ohne gezeichnetes Modell: Kasten nach Maß */
function boxes(p: Part, drop: number): Tris[] { const [w, h, d] = p.size, b = p.box ?? { min: [-w / 2, -drop - h, -d / 2] as Vec3, max: [w / 2, -drop, d / 2] as Vec3 }, s = b.max.map((x, k) => x - b.min[k]) as Vec3; return primitive("Cube", s).map((t) => ({ ...t, pos: move([1, 0, 0, b.min[0] + s[0] / 2, 0, 1, 0, b.min[1] + s[1] / 2, 0, 0, 1, b.min[2] + s[2] / 2], t.pos) })); }

// Ton der Bühnenvorlagen: ein Array an seinem Haken aufhängen, dazu die große Anlage der Festivalbühne mit eigenen PA-Türmen.
import { hungBy, swing } from "./axes.ts";
import { controls, docksOf, hitchOf, setValue } from "./joints.ts";
import type { Item, Quat, Vec3 } from "./plan.ts";
import { attach } from "./snap.ts";
import type { kit } from "./stage.ts";

type Kit = ReturnType<typeof kit>;
/**
 * Hängt ein Array an das zuletzt gesetzte Teil. `eye`: Punkt, an dem der Flugrahmen hängt, `pins`: Winkel unter jedem Element, das unterste hat keinen.
 * Vom Loch am Flugrahmen hängt die Neigung ab, gewählt ist das, bei dem sie `tilt` am nächsten kommt (Grad nach vorn unten). Schwerpunkt vereinfacht in der Gehäusemitte.
 */
export function flown({ items, parts, part, put }: Kit, a: { frame: string; element: string; pins: number[]; eye: Vec3; tilt?: number }, more: Partial<Item> = {}): void {
  const fp = part(a.frame), ep = part(a.element), slot = controls(fp).find((k) => k.id === "flugpunkt")!, hook = items.at(-1)!;
  let best: { items: Item[]; off: number } | null = null;
  for (let w = slot.min; w <= slot.max; w += slot.step!) {
    const frame: Item = { id: "rahmen", part: fp.id, pos: [0, 0, 0], rot: [0, 0, 0, 1], joints: setValue(slot, {}, w) }, at = docksOf(fp, frame).find((k) => k.id === "mitte")!.origin, set = [hook, frame];
    frame.pos = a.eye.map((x, i) => x - at[i]) as Vec3;
    for (let i = 0; i <= a.pins.length; i++) { const m: Item = { id: `l${i}`, part: ep.id, pos: [0, 0, 0], rot: [0, 0, 0, 1], ...(a.pins[i] ? { joints: { winkel: a.pins[i] } } : {}) }; Object.assign(m, attach(m, set.at(-1)!, set, parts)); set.push(m); }
    const now = swing("rahmen", set, parts); for (const i of set) Object.assign(i, now.get(i.id) ?? {});
    const hung = hungBy("rahmen", set, parts); if (!hung) continue;   // kippt um
    const off = Math.abs(hung.tilt - (a.tilt ?? 0)); if (!best || off < best.off) best = { items: set.slice(1), off };
  }
  for (const { id: _, part: p, pos, rot, joints } of best!.items) put(p, pos, { ...more, rot, ...(joints && Object.values(joints).some(Boolean) ? { joints } : {}) });
}

/** PA-Turm der Festivalbühne: Mitte, Abstand der Steher, Höhe der oberen Ecken, Mitte der vorderen Traverse */
const TOWER = { x: 8600, leg: 1145, y: 8397, z: 5900 }, CHORD = 120;
const UP: Quat = [0, 0, 0.707107, 0.707107], DEEP: Quat = [0, -0.707107, 0, 0.707107], T = (n: number) => `hofkon_290_4_${n}`;
/** KSL8 von oben nach unten: oben weit, unten nah */
export const KSL_PINS = [1, 2, 3, 4, 5, 6, 7];

/** 8 KSL8 je Seite an eigenen Türmen, davor SL-SUB oder V-GSUB in einer Reihe. `D` ist die halbe Tiefe der Bühne */
export function pa(k: Kit, D: number): void {
  const { part, put } = k, { x: X, leg, y, z } = TOWER, black: Partial<Item> = { finish: "schwarz" };
  for (const s of [-1, 1]) {
    const back = z - 2 * leg;
    for (const x of [s * X - leg, s * X + leg]) {
      for (const at of [back, z]) {
        put("unterlegholz_300_300_30", [x, 0, at]); put("hofkon_290_4_spindelaufnahme", [x, 30, at]);
        let h = 252; for (const n of [3000, 3000, 2000]) { put(T(n), [x, h + n / 2, at], { rot: UP, ...black }); h += n; }
        put("hofkon_290_4_xhd_boxcorner", [x, y, at], { rot: UP, ...black });
      }
      put(T(2000), [x, y, z - leg], { rot: DEEP, ...black });
    }
    for (const at of [back, z]) put(T(2000), [s * X, y, at], black);
    // Steelflex durch die vordere Traverse, Schäkel, Kettenzug, Flugrahmen in seinem Schäkel
    const sling = "safetex_sx_steel_020_1m", pin = "greenpin_g4161_2000", motor = "chainmaster_d8plus_1000_18", load = hitchOf(part(sling), {})!.docks[0].origin, eye = y + CHORD + load[1];
    put(sling, [s * X, y + CHORD, z - load[2]], { hitch: "durch" }); put(pin, [s * X, eye, z]);
    const hook = eye + part(pin).docks.find((d) => d.id === "bolzen")!.origin[1], low = part(motor).docks.find((d) => d.id === "oese")!.origin;
    put(motor, [s * X, hook, z]);
    flown(k, { frame: "dbaudio_z5721", element: "dbaudio_ksl8", pins: KSL_PINS, eye: [s * X, hook + low[1], z + low[2]], tilt: 5 });
  }
  // Bässe mit mindestens 60 cm Abstand, wie der Hersteller es für die Nierencharakteristik verlangt
  for (const [value, id, n, pitch] of [[0, "dbaudio_sl_sub", 6, 1950], [1, "dbaudio_v_gsub", 8, 1350]] as const) for (let i = 0; i < n; i++) put(id, [(i - (n - 1) / 2) * pitch, 0, D + 60 + part(id).size[2] / 2], { option: { choice: "bass", value } });
}
export const BASS = { id: "bass", name: "Bässe vor der Bühne", options: ["6 × SL-SUB", "8 × V-GSUB"], active: 0 };

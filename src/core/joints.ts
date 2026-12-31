// Bewegliche Teile und Anschlagarten: Lage von Verbindungspunkten und Klammern in der eingestellten Stellung.
import { Matrix4, Quaternion, Vector3 } from "three";
import type { Clamp, Dock, Hitch, Item, Joint, Part, Vec3 } from "./plan.ts";
import type { Pose } from "./snap.ts";

const v = (a: Vec3) => new Vector3(...a);
const RAD = Math.PI / 180;

/** Eigene Bewegung eines Gelenks um seine gezeichnete Lage, mm */
export function jointMatrix(j: Joint, value: number): Matrix4 {
  if (j.type === "slide") return new Matrix4().makeTranslation(v(j.axis).multiplyScalar(value));
  const o = v(j.origin);
  return new Matrix4().makeTranslation(o).multiply(new Matrix4().makeRotationAxis(v(j.axis), value * RAD)).multiply(new Matrix4().makeTranslation(o.negate()));
}
/** Stellung des beweglichen Teils `id` samt allem, woran es hängt */
export function partMatrix(part: Part, item: Pick<Item, "joints">, id?: string): Matrix4 {
  const j = part.motion?.find((x) => x.id === id);
  if (!j) return new Matrix4();
  return partMatrix(part, item, j.parent).multiply(jointMatrix(j, item.joints?.[j.id] ?? 0));
}
/** Gewählte Anschlagart, ohne Angabe die erste */
export const hitchOf = (part: Part, item: Pick<Item, "hitch">): Hitch | undefined => part.hitches?.find((h) => h.id === item.hitch) ?? part.hitches?.[0];

export function docksOf(part: Part, item: Pick<Item, "joints" | "hitch">): Dock[] {
  const docks = hitchOf(part, item)?.docks ?? part.docks;
  return docks.map((d) => {
    if (!d.part || !item.joints || !part.motion) return d;
    const m = partMatrix(part, item, d.part);
    return { ...d, origin: v(d.origin).applyMatrix4(m).toArray() as Vec3, axis: v(d.axis).transformDirection(m).toArray() as Vec3, up: v(d.up).transformDirection(m).toArray() as Vec3 };
  });
}
/** Klammern in der Lage des Teils: Mitte und Richtung des Rohrs, das sie greifen */
export function clampsOf(part: Part, item: Pick<Item, "joints" | "hitch">): Clamp[] {
  const h = hitchOf(part, item), list = h ? h.clamps : part.clamps ?? (part.clamp ? [{ id: "a", system: part.clamp, origin: [0, 0, 0] as Vec3, along: [1, 0, 0] as Vec3 }] : []);
  return list.map((c) => {
    if (!c.part || !item.joints || !part.motion) return c;
    const m = partMatrix(part, item, c.part);
    return { ...c, origin: v(c.origin).applyMatrix4(m).toArray() as Vec3, along: v(c.along).transformDirection(m).toArray() as Vec3 };
  });
}
/** Ausdehnung in der gewählten Anschlagart: Rohre oben, Last unten */
export function hitchBox(h: Hitch): { min: Vec3; max: Vec3 } {
  const p = [...h.clamps.map((c) => c.origin), ...h.docks.map((d) => d.origin)], r = h.clamps.length ? 53 : 28;
  return { min: [-34, Math.min(...p.map((x) => x[1])) - 28, Math.min(...p.map((x) => x[2])) - r], max: [34, Math.max(...p.map((x) => x[1])) + r, Math.max(...p.map((x) => x[2])) + r] };
}

/**
 * Lage einer Aussteifung, deren zwei Klammern je auf einem Gelenk sitzen, zwischen zwei Rohren.
 * `ends`: Mitte und Richtung der gegriffenen Rohre. Das Gelenk liegt quer zum Rohr, deshalb müssen beide Rohre in einer Ebene liegen.
 */
export function bracePose(part: Part, item: Pick<Item, "joints">, ends: [{ at: Vector3; dir: Vector3 }, { at: Vector3; dir: Vector3 }], normal: Vector3, pivots: [Vector3, Vector3]): Pose | null {
  const b = braceOf(part, item)!, x = pivots[1].clone().sub(pivots[0]).normalize(), y = normal.clone().cross(x), r = new Matrix4().makeBasis(x, y, normal), back = r.clone().transpose(), joints = { ...item.joints };
  for (const k of [0, 1] as const) {
    const e = b.ends[k], to = ends[k].at.clone().sub(pivots[k]).transformDirection(back), from = e.arm, w = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y) / RAD * Math.sign(e.joint.axis[2]);
    if (w < e.joint.min - 0.01 || w > e.joint.max + 0.01) return null;
    joints[e.joint.id] = Math.round(w * 100) / 100;
  }
  const q = new Quaternion().setFromRotationMatrix(r), pos = pivots[0].clone().sub(b.ends[0].pivot.clone().applyQuaternion(q));
  return { pos: pos.toArray().map((n) => Math.round(n * 100) / 100 + 0) as Vec3, rot: q.toArray().map((n) => Math.round(n * 1e6) / 1e6 + 0) as Pose["rot"], joints };
}
/** Maße einer Aussteifung: Gelenkpunkte in der aktuellen Länge und Arme bis zur Rohrmitte. null, wenn das Teil anders gebaut ist */
export function braceOf(part: Part, item: Pick<Item, "joints">) {
  if (part.clamps?.length !== 2) return null;
  const ends = part.clamps.map((c) => { const joint = part.motion?.find((j) => j.id === c.part && j.type === "hinge" && Math.abs(j.axis[2]) > 0.999); return joint && { joint, pivot: v(joint.origin).applyMatrix4(partMatrix(part, item, joint.parent)), arm: v(c.origin).sub(v(joint.origin)) }; });
  if (!ends[0] || !ends[1]) return null;
  return { ends: [ends[0], ends[1]] as const, length: ends[0].pivot.distanceTo(ends[1].pivot), reach: ends[0].arm.length() };
}

/** Ein Regler: ein Gelenk oder mehrere mit gemeinsamem Antrieb (Teleskop). Der Wert ist der Weg ab gezeichneter Lage */
export interface Control { id: string; name: string; type: Joint["type"]; joints: Joint[]; min: number; max: number; step?: number; zero: number; endless: boolean }
export function controls(part: Part): Control[] {
  const out: Control[] = [];
  for (const j of part.motion ?? []) {
    const c = j.drive ? out.find((x) => x.joints[0].drive === j.drive) : undefined;
    if (c) { c.joints.push(j); c.max += j.max; continue; }
    out.push({ id: j.id, name: j.name, type: j.type, joints: [j], min: j.min, max: j.max, step: j.step, zero: j.zero ?? 0, endless: j.type === "hinge" && j.max - j.min >= 360 });
  }
  return out;
}
export const valueOf = (c: Control, item: Pick<Item, "joints">) => c.joints.reduce((s, j) => s + (item.joints?.[j.id] ?? 0), 0);
/** Hält einen Wert in den Grenzen und auf den Stufen. Endlose Achsen laufen über 180° hinaus weiter */
export function limit(c: Pick<Control, "min" | "max" | "step" | "endless">, v: number): number {
  if (c.endless) { const w = ((v + 180) % 360 + 360) % 360 - 180; return w === -180 ? 180 : w; }
  return Math.max(c.min, Math.min(c.max, c.step ? Math.round((v - c.min) / c.step) * c.step + c.min : v));
}
export function setValue(c: Control, item: Pick<Item, "joints">, v: number): Record<string, number> {
  const out = { ...item.joints }; for (const j of c.joints) out[j.id] = Math.round((c.joints.length > 1 ? (v * j.max) / c.max : v) * 1000) / 1000 + 0; return out;
}
/** Sitzt `id` auf einem Teil, das sich schieben lässt? */
export const slides = (part: Part, id?: string): boolean => !!part.motion?.some((j) => j.id === id && j.type === "slide");
/** Hängt das bewegliche Teil `id` an `root` oder ist es selbst? */
export const under = (part: Part, id: string | undefined, roots: Set<string>): boolean => { for (let j = part.motion?.find((x) => x.id === id); j; j = part.motion!.find((x) => x.id === j!.parent)) if (roots.has(j.id)) return true; return false; };

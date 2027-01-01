// Plastische Anschlüsse und Bedienteile: Formen aus der Library (rackmanufaktur/wiring.json, models3d), gebaut vom gemeinsamen
// Zeichencode public/assets/rack3d.js. Den teilen sich Library, Rack-Manufaktur und Vision: dort ändern, hier nur kopieren.
import { Group, type Object3D } from "three";
import type { Connector } from "../core/panel.ts";
import type { Part } from "../core/plan.ts";
import { HE, units } from "../core/rack.ts";
import type { DeviceView } from "../core/wiring.ts";
import { viewData } from "./front.ts";
import { flat, OLD, once, script } from "./kit.ts";

interface Block { r0: number; r1: number; d?: number; w?: number; h?: number; m: "flange" | "front" | "body" | "rear" }
interface Mark { t: string; x: number; y: number; c?: string; rot?: number; fm?: unknown }
declare global { interface Window { Rack3D?: { FINISH: Record<string, { body: number }>; setModels(m: unknown): void; part(three: unknown, e: unknown): Object3D | null; connector(three: unknown, key: string, con: unknown): { end: number; parts: Block[]; front: Object3D | null } } } }

async function tools(load: () => Promise<unknown>) {
  const [models] = await Promise.all([load(), script("rack3d.js")]); if (!models) return null;
  window.Rack3D!.setModels(models); return window.Rack3D!;
}
/** Steckverbinder: vorn sein Modell, Ursprung auf dem Blech, dazu die Blöcke dahinter. null ohne Formen der Library */
export async function connectorForm(key: string, con: Connector, behind: boolean, load: () => Promise<unknown>): Promise<{ front: Object3D | null; end: number; parts: Block[] } | null> {
  const t = await tools(load).catch(() => null); if (!t) return null;
  const c = t.connector(OLD, key, { ...con, mount: behind ? "r" : "f" }); return { front: c.front, end: c.end, parts: c.parts.filter((q) => q.m === "body" || q.m === "rear") };
}

/** Was ein Gerät über Kasten und Bild hinaus zeigt: Farbe und Breite des Gehäuses, Anschlüsse und Bedienteile */
export interface Form { color?: number; wide?: number; parts: Group | null }
export async function deviceForm(url: string, p: Part, load: () => Promise<unknown>): Promise<Form | null> {
  const [t, v] = await Promise.all([tools(load), viewData(url) as Promise<Omit<DeviceView, "f" | "r"> & { real?: boolean; f?: Mark[]; r?: Mark[] }>]); if (!t || !v) return null;
  const [w, h, d] = p.size, color = t.FINISH[v.f?.find((e) => e.t === "plate")?.c ?? ""]?.body, wide = v.w ?? v.hw, form = { ...(color === undefined ? {} : { color }), ...(wide ? { wide } : {}) };
  if (!v.real) return { ...form, parts: null };
  const H = v.w ? v.h! : (units(p) ?? 1) * HE, sx = v.w ? w / v.w : 1, sy = h / H;
  const parts = await once(`geraet|${url}|${p.size}`, async () => {
    const g = new Group();
    for (const [dir, list, W] of [[1, v.f, v.w ?? w], [-1, v.r, wide ?? w]] as const) for (const e of list ?? []) {
      const q = t.part(OLD, e.fm ? e : { ...e, rm: true }); if (!q) continue;
      q.position.set(dir * (e.x - W / 2) * sx, (H / 2 - e.y) * sy, dir * (d / 2 + 0.6)); if (dir < 0) q.rotation.y = Math.PI; if (e.rot) q.rotation.z = (-e.rot * Math.PI) / 180; g.add(q);
    }
    return flat(g);
  });
  parts?.traverse((o) => { o.name = "form"; o.raycast = () => {}; }); return { ...form, parts };   // Anklicken und Einfärben übernimmt der Kasten dahinter
}

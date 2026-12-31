// Eigene 3D-Dateien: einlesen, prüfen, vermessen. Sie liegen als base64 im Dokument (`Plan.files`).
import { Box3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { checkGlb, type Make } from "../core/make.ts";
import type { Vec3 } from "../core/plan.ts";

/** Größer wird die Plandatei unhandlich */
const MAX = 8;
export async function parseGlb(b: ArrayBuffer): Promise<Object3D> { checkGlb(b); const g = await new GLTFLoader().parseAsync(b, ""); g.scene.scale.setScalar(1000); return g.scene; }
export const fromBase64 = (s: string): ArrayBuffer => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function toBase64(b: ArrayBuffer): string { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }

export async function readModel(f: File): Promise<{ make: Extract<Make, { kind: "datei" }>; data: string }> {
  if (f.size > MAX * 1e6) throw new Error(`Die Datei hat ${(f.size / 1e6).toLocaleString("de", { maximumFractionDigits: 1 })} MB, möglich sind ${MAX} MB.`);
  const raw = await f.arrayBuffer(); checkGlb(raw);
  let o: Object3D; try { o = await parseGlb(raw); } catch { throw new Error("Das 3D-Modell lässt sich nicht lesen. Komprimierte Modelle (Draco, KTX2) gehen noch nicht."); }
  o.updateMatrixWorld(true); const b = new Box3().setFromObject(o); if (b.isEmpty()) throw new Error("Die 3D-Datei enthält keine Flächen.");
  const arr = (v: { toArray(): number[] }) => v.toArray().map((x) => Math.round(x * 10) / 10) as Vec3, min = arr(b.min), max = arr(b.max);
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", raw)), file = [...sum.slice(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
  return { make: { kind: "datei", name: f.name, file, box: { min, max }, size: max.map((x, k) => Math.round((x - min[k]) * 10) / 10) as Vec3 }, data: toBase64(raw) };
}
